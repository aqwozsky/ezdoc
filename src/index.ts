// src/index.ts

import { Command, Option } from "commander";
import path from "node:path";
import chalk from "chalk";
import ora from "ora";
import { runAsk } from "./commands/ask.js";
import { runInit } from "./commands/init.js";
import { clearMemory, getMessages } from "./core/memory.js";
import { getIndexStats, clearIndex, storeChunks } from "./core/retriever.js";
import { loadConfig, saveConfig } from "./utils/config.js";
import { Install } from "./commands/install.js";
import { processFile } from "./core/embedder.js";
import { downloadDocument } from "./commands/fetch.js";
import { runWatch } from "./commands/watch.js";
import {
  runServe,
  stopDaemon,
} from "./commands/serve.js";
import {
  checkForUpdate,
  setAutoCheck,
  fetchRemoteVersion,
  isUpdateAvailable,
  getLocalVersion,
} from "./core/update.js";

const config = loadConfig();

const program = new Command();

program
  .name("ezdoc")
  .description("Offline-first AI documentation assistant")
  .version(getLocalVersion());

// ---------------------------------------------------------------------------
// ezdoc install
// ---------------------------------------------------------------------------
const installCommand = program
  .command("install")
  .description("Install EZDOC to your home folder.");

installCommand.action(async () => {
  const readline = await import("node:readline/promises");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  const answer = await rl.question(
    chalk.cyan("Install ezdoc to ~/.config/.ezdoc? (y/n) "),
  );
  rl.close();
  await Install(answer);
});

// ---------------------------------------------------------------------------
// ezdoc ask "<question>"
// ---------------------------------------------------------------------------

program
  .command("ask <question>")
  .description("Ask a question about your documentation")
  .option("--model <name>", "Override the LLM model for this query")
  .action(async (question: string, options: { model?: string }) => {
    await runAsk(question, options.model);
  });

// ---------------------------------------------------------------------------
// ezdoc init --path <dir>
// ---------------------------------------------------------------------------

program
  .command("init")
  .description("Index a documentation folder")
  .requiredOption("--path <dir>", "Path to documentation folder")
  .option("--force", "Clear existing index before re-indexing")
  .action(async (options: { path: string; force?: boolean }) => {
    await runInit(options.path, options.force);
  });

// ---------------------------------------------------------------------------
// ezdoc memory
// ---------------------------------------------------------------------------

const memory = program
  .command("memory")
  .description("Manage conversation memory");

memory
  .command("list")
  .description("Show conversation history")
  .action(() => {
    const messages = getMessages();

    if (messages.length === 0) {
      console.log(chalk.dim("No conversation history yet."));
      return;
    }

    console.log("\n" + chalk.bold("Conversation History:") + "\n");

    for (const msg of messages) {
      const date = new Date(msg.timestamp).toLocaleString();
      const role =
        msg.role === "user"
          ? chalk.cyan.bold("You")
          : chalk.green.bold("EZDOC");
      console.log(`${role} ${chalk.dim(date)}`);
      console.log(msg.content);
      console.log();
    }
  });

memory
  .command("clear")
  .description("Clear all conversation history")
  .action(() => {
    clearMemory();
    console.log(chalk.green("✓ Memory cleared."));
  });

// ---------------------------------------------------------------------------
// ezdoc index
// ---------------------------------------------------------------------------

const index = program.command("index").description("Manage the document index");

index
  .command("status")
  .description("Show index information")
  .action(async () => {
    try {
      const stats = await getIndexStats();
      const config = loadConfig();
      console.log("\n" + chalk.bold("Index Status:") + "\n");
      console.log(chalk.dim(`  Collection: ${stats.name}`));
      console.log(chalk.dim(`  Chunks:     ${stats.count}`));
      console.log(chalk.dim(`  Docs path:  ${config.docsPath || "not set"}`));
    } catch {
      console.error(
        chalk.red("Could not connect to index. Is ChromaDB running?"),
      );
    }
  });

index
  .command("rebuild")
  .description("Rebuild the document index from scratch")
  .action(async () => {
    const config = loadConfig();

    if (!config.docsPath) {
      console.error(
        chalk.red("No docs path set. Run: ezdoc init --path <dir>"),
      );
      process.exit(1);
    }

    const { runInit } = await import("./commands/init.js");
    await clearIndex();
    await runInit(config.docsPath);
  });

// ---------------------------------------------------------------------------
// ezdoc config
// ---------------------------------------------------------------------------

program
  .command("config")
  .description("View or edit configuration")
  .option("--set <key=value>", "Set a config value")
  .action((options: { set?: string }) => {
    const config = loadConfig();

    if (options.set) {
      const [key, ...rest] = options.set.split("=");
      const value = rest.join("=");

      if (!key || !value) {
        console.error(chalk.red("Invalid format. Use: --set key=value"));
        process.exit(1);
      }

      const updated = { ...config, [key]: value };
      saveConfig(updated);
      console.log(chalk.green(`✓ Set ${key} = ${value}`));
      return;
    }

    console.log("\n" + chalk.bold("Current Config:") + "\n");
    for (const [k, v] of Object.entries(config)) {
      console.log(`  ${chalk.cyan(k)}: ${chalk.white(String(v))}`);
    }
  });

// ---------------------------------------------------------------------------
// add <file>
// ---------------------------------------------------------------------------

program
  .command("add <file>")
  .description("Add a single file to the document index")
  .action(async (file: string) => {
    const ext = path.extname(file).toLowerCase();
    if (![".md", ".pdf", ".html"].includes(ext)) {
      console.log(
        chalk.red("Unsupported file format. Supported: .md, .pdf, .html"),
      );
      process.exit(1);
    }

    const chunks = await processFile(file);
    if (chunks.length === 0) {
      console.log(chalk.yellow("No content extracted from file."));
      process.exit(0);
    }

    await storeChunks(chunks);
    console.log(chalk.green(`✓ Added: ${file} (${chunks.length} chunks)`));
  });

// ---------------------------------------------------------------------------
// ezdoc fetch <url> [path]
// ---------------------------------------------------------------------------
program
  .command("fetch <url> [path]")
  .description("Download a document from a URL and optionally index it")
  .option("--index", "Add the downloaded file to the index")
  .action(
    async (
      url: string,
      savePath: string | undefined,
      options: { index?: boolean },
    ) => {
      const targetPath =
        savePath ?? path.join(config.docsPath, path.basename(url));
      const spinner = ora("Downloading document...").start();
      try {
        await downloadDocument(url, targetPath);
        spinner.succeed(chalk.green(`✓ Downloaded to ${targetPath}`));
      } catch (err) {
        spinner.fail(chalk.red(`Download failed: ${(err as Error).message}`));
        process.exit(1);
      }

      if (options.index) {
        const spinner2 = ora("Indexing...").start();
        try {
          const chunks = await processFile(targetPath);
          if (chunks.length > 0) {
            await storeChunks(chunks);
            spinner2.succeed(
              chalk.green(`✓ Indexed (${chunks.length} chunks)`),
            );
          } else {
            spinner2.warn(chalk.yellow("No content extracted, skipping index"));
          }
        } catch (err) {
          spinner2.fail(chalk.red(`Index failed: ${(err as Error).message}`));
        }
      }
    },
  );

// ---------------------------------------------------------------------------
// watch
// ---------------------------------------------------------------------------
program
  .command("watch")
  .description("Watch a directory and auto-index changes")
  .option("--path <dir>", "Directory to watch")
  .action((options: { path?: string }) => {
    const dir = options.path ?? config.docsPath;
    if (!dir) {
      console.error(
        chalk.red("No path. Use --path <dir> or run ezdoc init first."),
      );
      process.exit(1);
    }
    runWatch(dir);
  });

// ---------------------------------------------------------------------------
// ezdoc serve
// ---------------------------------------------------------------------------

program
  .command("serve")
  .description("Start HTTP API server")
  .option("--port <number>", "Port to listen on", "3000")
  .option("--daemon", "Run in background (daemon mode)")
  .action(async (options: { port?: string; daemon?: boolean }) => {
    const port = parseInt(options.port ?? "3000");
    const daemon = options.daemon === true;
    await runServe(port, daemon);
  });

// ---------------------------------------------------------------------------
// ezdoc stop
// ---------------------------------------------------------------------------

program
  .command("stop")
  .description("Stop the background server daemon")
  .action(() => {
    stopDaemon();
  });

// ---------------------------------------------------------------------------
// ezdoc update
// ---------------------------------------------------------------------------

program
  .command("update")
  .description("Check for or install updates")
  .option("--check", "Check if an update is available")
  .option("--always <value>", "Enable or disable auto-check (true/false)")
  .action(async (options: { check?: boolean; always?: string }) => {
    // --always true/false
    if (options.always !== undefined) {
      setAutoCheck(options.always === "true");
      return;
    }

    // --check
    if (options.check) {
      const remote = await fetchRemoteVersion();
      if (!remote) {
        console.log(chalk.red("Could not reach update server."));
        return;
      }
      const local = getLocalVersion();
      if (isUpdateAvailable(local, remote)) {
        console.log(chalk.yellow(`Update available: ${local} → ${remote}`));
        console.log(chalk.dim("Run: ezdoc update"));
      } else {
        console.log(chalk.green(`✓ Already up to date (${local})`));
      }
      return;
    }

    // Default: install update via git pull
    console.log(chalk.cyan("Checking for updates..."));
    const remote = await fetchRemoteVersion();
    if (!remote) {
      console.log(chalk.red("Could not reach update server."));
      return;
    }
    const local = getLocalVersion();
    if (!isUpdateAvailable(local, remote)) {
      console.log(chalk.green(`✓ Already up to date (${local})`));
      return;
    }

    console.log(chalk.yellow(`Updating ${local} → ${remote}...`));
    const { execSync } = await import("node:child_process");
    try {
      const repoDir = new URL("..", import.meta.url).pathname;
      execSync("git pull", { cwd: repoDir, stdio: "inherit" });
      execSync("bash install.sh", { cwd: repoDir, stdio: "inherit" });
      console.log(chalk.green("✓ Update complete!"));
    } catch {
      console.log(chalk.red("Update failed. Try: git pull && bash install.sh"));
    }
  });

// ---------------------------------------------------------------------------
// Auto-check for updates (fire-and-forget, won't block commands)
// ---------------------------------------------------------------------------

if (config.autoCheck) {
  checkForUpdate();
}

// ---------------------------------------------------------------------------
// Parse
// ---------------------------------------------------------------------------

program.parse(process.argv);
