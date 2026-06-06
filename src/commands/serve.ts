// src/commands/serve.ts

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import chalk from "chalk";
import { embedText } from "../core/embedder.js";
import { queryChunks, getIndexStats } from "../core/retriever.js";
import { streamAskLLM } from "../core/llm.js";
import { getLastNMessages, addMessage } from "../core/memory.js";
import { loadConfig } from "../utils/config.js";
import { getLocalVersion } from "../core/update.js";

const DEFAULT_PORT = 3000;
const CHROMA_PORT = 8000;
const CHROMA_DATA = "/tmp/ezdoc-chroma";

function pidFile(): string {
  return path.join(os.homedir(), ".ezdoc", "server.pid");
}

function logFile(): string {
  return path.join(os.homedir(), ".ezdoc", "server.log");
}

// ---------------------------------------------------------------------------
// ChromaDB launcher
// ---------------------------------------------------------------------------

function startChromaDB(): Promise<void> {
  return new Promise((resolve) => {
    // Check if already running
    fetch(`http://localhost:${CHROMA_PORT}/api/v2/heartbeat`)
      .then(() => {
        console.log(chalk.dim(`  ChromaDB already running on :${CHROMA_PORT}`));
        resolve();
      })
      .catch(() => {
        console.log(chalk.dim(`  Starting ChromaDB on :${CHROMA_PORT}...`));
        const child = spawn(
          "uvx",
          ["--from", "chromadb", "chroma", "run", "--path", CHROMA_DATA, "--port", String(CHROMA_PORT)],
          { detached: true, stdio: "ignore" },
        );
        child.unref();

        // Wait for it to be ready
        let attempts = 0;
        const check = setInterval(async () => {
          try {
            await fetch(`http://localhost:${CHROMA_PORT}/api/v2/heartbeat`);
            clearInterval(check);
            console.log(chalk.green(`  ✓ ChromaDB ready`));
            resolve();
          } catch {
            attempts++;
            if (attempts > 30) {
              clearInterval(check);
              console.log(chalk.red(`  ✗ ChromaDB failed to start`));
              resolve(); // continue anyway, server will just report error
            }
          }
        }, 500);
      });
  });
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function parseBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => resolve(body));
  });
}

function json(res: ServerResponse, data: unknown, code = 200) {
  res.writeHead(code, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

// ---------------------------------------------------------------------------
// HTTP Server
// ---------------------------------------------------------------------------

export async function runServe(port: number, daemon = false) {
  // --daemon: spawn detached child and exit
  if (daemon) {
    // Already running?
    const pidPath = pidFile();
    if (fs.existsSync(pidPath)) {
      const oldPid = parseInt(fs.readFileSync(pidPath, "utf8").trim());
      try {
        process.kill(oldPid, 0); // check if alive
        console.log(chalk.yellow(`Server already running (PID ${oldPid}).`));
        console.log(chalk.dim(`  Stop it first: ezdoc stop`));
        console.log(chalk.dim(`  Check status:  curl http://localhost:${port}/health`));
        process.exit(0);
      } catch {
        // stale PID
        fs.unlinkSync(pidPath);
      }
    }

    const script = process.argv[1]!;
    const logPath = logFile();
    const fd = fs.openSync(logPath, "a");

    // Cast needed: TS can't reconcile fd numbers in stdio tuple
    const child = spawn(
      process.execPath,
      [script, "serve", "--port", String(port)],
      {
        detached: true,
        stdio: ["ignore", fd, fd],
      },
    );

    child.unref();
    fs.writeFileSync(pidPath, String(child.pid ?? ""));

    console.log(chalk.green(`✓ Server started (PID ${child.pid}) on http://localhost:${port}`));
    console.log(chalk.dim(`  Logs: ${logPath}`));
    console.log(chalk.dim(`  Stop:  ezdoc stop`));
    return;
  }

  // Foreground mode — normal server
  console.log(chalk.cyan("\n  Starting ezdoc server..."));

  // Start ChromaDB first
  await startChromaDB();

  const server = createServer(async (req, res) => {
    // CORS
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }

    // GET /health
    if (req.method === "GET" && req.url === "/health") {
      return json(res, { status: "ok", version: getLocalVersion() });
    }

    // GET /status
    if (req.method === "GET" && req.url === "/status") {
      const config = loadConfig();
      try {
        const stats = await getIndexStats();
        return json(res, {
          running: true,
          port,
          chunks: stats.count,
          docsPath: config.docsPath,
          model: config.model,
        });
      } catch {
        return json(res, { running: true, port, error: "ChromaDB unreachable" });
      }
    }

    // POST /ask
    if (req.method === "POST" && req.url === "/ask") {
      try {
        const body = await parseBody(req);
        const { question, model } = JSON.parse(body);

        if (!question) {
          return json(res, { error: "Missing 'question' field" }, 400);
        }

        const embedding = await embedText(question);
        const results = await queryChunks(embedding);

        if (results.length === 0) {
          return json(res, { answer: "No relevant documentation found.", sources: [], tag: "From knowledge" });
        }

        const context = results
          .map((r, i) => `[${i + 1}] (${path.basename(r.chunk.filePath)})\n${r.chunk.content}`)
          .join("\n\n---\n\n");

        const history = getLastNMessages(6);
        let answer = "";
        await streamAskLLM(question, context, history, (chunk) => {
          answer += chunk;
        }, model);

        addMessage("user", question);
        addMessage("assistant", answer);

        const sources = [...new Set(results.map((r) => r.chunk.filePath))]
          .slice(0, 3)
          .map((file) => {
            const match = results.find((r) => r.chunk.filePath === file);
            return { file, score: match ? Math.round(match.score * 100) : 0 };
          });

        return json(res, { answer, sources, tag: answer.startsWith("[") ? answer.split("]")[0] + "]" : "Mixed" });
      } catch (err) {
        return json(res, { error: (err as Error).message }, 500);
      }
    }

    json(res, { error: "Not found" }, 404);
  });

  server.listen(port, () => {
    console.log(chalk.green(`\n✓ Server running on http://localhost:${port}`));
    console.log(chalk.dim(`  POST /ask   — query your docs`));
    console.log(chalk.dim(`  GET  /health — health check`));
    console.log(chalk.dim(`  GET  /status — server status`));
    console.log(chalk.dim(`\n  Press Ctrl+C to stop.\n`));
  });
}

// ---------------------------------------------------------------------------
// Stop daemon
// ---------------------------------------------------------------------------

export function stopDaemon() {
  const pidPath = pidFile();
  if (!fs.existsSync(pidPath)) {
    console.log(chalk.yellow("No server running (no PID file)."));
    return;
  }

  const pid = parseInt(fs.readFileSync(pidPath, "utf8").trim());
  try {
    process.kill(pid, "SIGTERM");
    console.log(chalk.green(`✓ Server stopped (PID ${pid}).`));
  } catch {
    console.log(chalk.yellow(`PID ${pid} not found — removing stale PID file.`));
  }

  try { fs.unlinkSync(pidPath); } catch { /* ok */ }
}
