// src/commands/ask.ts

import path from "node:path";
import chalk from "chalk";
import ora from "ora";
import { embedText } from "../core/embedder.js";
import { queryChunks } from "../core/retriever.js";
import { streamAskLLM, checkOllamaConnection } from "../core/llm.js";
import { addMessage, getLastNMessages } from "../core/memory.js";
import { loadConfig } from "../utils/config.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function buildContext(
  results: Awaited<ReturnType<typeof queryChunks>>,
): string {
  return results
    .map((r, i) => {
      const fileName = path.basename(r.chunk.filePath);
      return `[${i + 1}] (${fileName})\n${r.chunk.content}`;
    })
    .join("\n\n---\n\n");
}

function printSources(results: Awaited<ReturnType<typeof queryChunks>>): void {
  const seen = new Set<string>();
  const sources = results
    .filter((r) => {
      if (seen.has(r.chunk.filePath)) return false;
      seen.add(r.chunk.filePath);
      return true;
    })
    .slice(0, 3);

  if (sources.length === 0) return;

  console.log("\n" + chalk.dim("─".repeat(40)));
  console.log(chalk.dim("Sources:"));
  for (const s of sources) {
    const score = Math.round(s.score * 100);
    console.log(chalk.dim(`  • ${s.chunk.filePath} (${score}% match)`));
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export async function runAsk(question: string, llmName?: string): Promise<void> {
  const config = loadConfig();
  const spinner = ora();

  // 1. Check Ollama
  spinner.start("Connecting to Ollama...");
  const connected = await checkOllamaConnection();
  if (!connected) {
    spinner.fail(
      chalk.red("Ollama is not running. Start it with: ollama serve"),
    );
    process.exit(1);
  }
  spinner.succeed(chalk.dim("Ollama connected"));

  // 2. Check docs are indexed
  if (!config.docsPath) {
    console.error(chalk.red("No docs indexed. Run: ezdoc init --path <dir>"));
    process.exit(1);
  }

  // 3. Embed question
  spinner.start("Embedding your question...");
  let queryEmbedding: number[];
  try {
    queryEmbedding = await embedText(question);
  } catch {
    spinner.fail(
      chalk.red("Failed to embed question. Is nomic-embed-text pulled?"),
    );
    process.exit(1);
  }
  spinner.succeed(chalk.dim("Question embedded"));

  // 4. Retrieve relevant chunks
  spinner.start("Searching through your documentation...");
  const results = await queryChunks(queryEmbedding);
  if (results.length === 0) {
    spinner.fail(chalk.yellow("No relevant documentation found."));
    process.exit(0);
  }
  spinner.succeed(
    chalk.dim(`Found ${results.length} relevant chunk${results.length > 1 ? "s" : ""}`),
  );

  // 5. Build context + history
  spinner.start("Preparing context...");
  const context = buildContext(results);
  const history = getLastNMessages(6);
  spinner.succeed(chalk.dim("Context ready"));

  // 6. Stream answer
  console.log("\n" + chalk.bold.cyan("Thinking...") + "\n");

  let fullAnswer = "";
  let firstChunk = true;
  await streamAskLLM(question, context, history, (chunk) => {
    if (firstChunk) {
      firstChunk = false;
    }
    process.stdout.write(chalk.white(chunk));
    fullAnswer += chunk;
  }, llmName);

  console.log("\n");

  // 7. Save to memory
  addMessage("user", question);
  addMessage("assistant", fullAnswer);

  // 8. Print sources
  printSources(results);
}
