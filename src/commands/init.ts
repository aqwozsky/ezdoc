// src/commands/init.ts

import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import ora from "ora";
import { scanDirectory, ingestDirectory } from "../core/embedder.js";
import { storeChunks, clearIndex } from "../core/retriever.js";
import { loadConfig, saveConfig } from "../utils/config.js";
import { checkOllamaConnection } from "../core/llm.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000);
  const s = Math.floor((ms % 60_000) / 1000);
  return `${m}m ${s}s`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

function getDirSize(dirPath: string): number {
  let total = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else total += fs.statSync(full).size;
    }
  };
  walk(dirPath);
  return total;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export async function runInit(docsPath: string, force = false): Promise<void> {
  const absPath = path.resolve(docsPath);

  // 1. Validate path
  if (!fs.existsSync(absPath)) {
    console.error(chalk.red(`Path does not exist: ${absPath}`));
    process.exit(1);
  }

  if (!fs.statSync(absPath).isDirectory()) {
    console.error(chalk.red(`Path is not a directory: ${absPath}`));
    process.exit(1);
  }

  // 2. Optional: clear existing index before re-indexing
  if (force) {
    const spinner = ora("Clearing existing index...").start();
    await clearIndex();
    spinner.succeed(chalk.dim("Index cleared"));
  }

  // 2. Check Ollama
  const spinner = ora("Connecting to Ollama...").start();
  const connected = await checkOllamaConnection();
  if (!connected) {
    spinner.fail(
      chalk.red("Ollama is not running. Start it with: ollama serve"),
    );
    process.exit(1);
  }
  spinner.succeed(chalk.dim("Ollama connected"));

  // 3. Scan files
  spinner.start("Scanning files...");
  const files = scanDirectory(absPath);

  if (files.length === 0) {
    spinner.fail(chalk.yellow("No supported files found (.md, .pdf, .html)"));
    process.exit(0);
  }

  const dirSize = getDirSize(absPath);
  spinner.succeed(
    chalk.dim(`Found ${files.length} files (${formatBytes(dirSize)})`),
  );

  // 4. Ingest
  console.log("\n" + chalk.bold("Indexing documents...") + "\n");

  const startTime = Date.now();
  let totalChunks = 0;
  let failedFiles = 0;

  const results = await ingestDirectory(absPath, {
    concurrency: 2,
    onProgress: (done, total, filePath) => {
      const fileName = path.relative(absPath, filePath);
      const pct = Math.round((done / total) * 100);
      process.stdout.write(
        `\r${chalk.cyan(`[${pct}%]`)} ${chalk.dim(`${done}/${total}`)} ${chalk.white(fileName.slice(0, 50))}`,
      );
    },
  });

  process.stdout.write("\n\n");

  // 5. Store chunks
  spinner.start("Storing in index...");

  for (const result of results) {
    if (result.error) {
      failedFiles++;
      console.warn(
        chalk.yellow(
          `\n  ⚠ Skipped: ${result.filePath} — ${result.error.message}`,
        ),
      );
      continue;
    }

    await storeChunks(result.chunks);
    totalChunks += result.chunks.length;
  }

  spinner.succeed(chalk.dim("Index updated"));

  // 6. Save config
  const config = loadConfig();
  saveConfig({ ...config, docsPath: absPath });

  // 7. Summary
  const duration = Date.now() - startTime;
  console.log("\n" + chalk.bold.green("✓ Indexing complete!"));
  console.log(
    chalk.dim(`  Files:    ${results.length - failedFiles}/${results.length}`),
  );
  console.log(chalk.dim(`  Chunks:   ${totalChunks}`));
  console.log(chalk.dim(`  Duration: ${formatDuration(duration)}`));

  if (failedFiles > 0) {
    console.log(chalk.yellow(`  Failed:   ${failedFiles} file(s) skipped`));
  }

  console.log(
    "\n" + chalk.dim('Ready! Ask questions with: ezdoc ask "<your question>"'),
  );
}
