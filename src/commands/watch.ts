import fs from "node:fs";
import path from "node:path";
import chalk from "chalk";
import { processFile } from "../core/embedder.js";
import { storeChunks } from "../core/retriever.js";

const SUPPORTED = [".md", ".pdf", ".html"];

function isSupported(file: string): boolean {
  return SUPPORTED.includes(path.extname(file).toLowerCase());
}

export async function indexFile(FilePath: string) {
  try {
    const chunks = await processFile(FilePath);
    if (chunks.length > 0) {
      await storeChunks(chunks);
      console.log(
        chalk.green(
          `Indexed: ${path.basename(FilePath)} (${chunks.length}) chuks`,
        ),
      );
    }
  } catch (err) {
    console.log(
      chalk.yellow(
        `Skipped: ${path.basename(FilePath)} - ${(err as Error).message}`,
      ),
    );
  }
}

export function runWatch(dir: string) {
  const absDir = path.resolve(dir);

  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    console.error(chalk.red(`Not a directory: ${absDir}`));
    process.exit(1);
  }

  console.log(chalk.cyan(`Watching: ${absDir}`));
  console.log(chalk.dim("Press Ctrl+C to stop.\n"));

  fs.watch(absDir, { recursive: true }, async (eventType, fileName) => {
    if (!fileName || eventType !== "change") return;

    const filePath = path.join(absDir, fileName);

    //Debounce
    if (!isSupported(filePath)) return;

    //The folder is there?
    if (!fs.existsSync(filePath)) return;

    console.log(chalk.dim(`\n Dedected: ${fileName}`));
    await indexFile(filePath);
  });

  // Infinite loop
  process.on("SIGINT", () => {
    console.log(chalk.dim(`Stopped watching.`));
    process.exit(0);
  });
}
