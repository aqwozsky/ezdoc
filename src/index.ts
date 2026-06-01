// src/index.ts

import { Command } from "commander";
import chalk from "chalk";
import { runAsk } from "./commands/ask.js";
import { runInit } from "./commands/init.js";
import { clearMemory, getMessages } from "./core/memory.js";
import { getIndexStats, clearIndex } from "./core/retriever.js";
import { loadConfig, saveConfig } from "./utils/config.js";
import { Install } from "./commands/install.js";

const program = new Command();

program
  .name("ezdoc")
  .description("Offline-first AI documentation assistant")
  .version("1.0.0");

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
  .action(async (question: string) => {
    await runAsk(question);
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
// Parse
// ---------------------------------------------------------------------------

program.parse(process.argv);
