import { mkdir, stat, writeFile, copyFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { existsSync } from "node:fs";
import chalk from "chalk";

import {
  CONFIG_PATH,
  defaultJsonConfig,
  EZDOC_DIR,
} from "../utils/config.js";

// Vars
const folderName = ".ezdoc";
const installationPath = path.join(os.homedir(), ".config", folderName);

export async function checkDotFolder(): Promise<boolean> {
  try {
    const stats = await stat(installationPath);
    return stats.isDirectory();
  } catch {
    return false;
  }
}

export async function createDotFolder() {
  try {
    if (!(await checkDotFolder())) {
      console.log(
        chalk.green(`Creating ${folderName} in ${installationPath}...`),
      );

      await mkdir(installationPath, {
        recursive: true,
      });

      console.log(chalk.green("Folder created."));
    }
  } catch (err) {
    console.error(err);
  }
}

export async function createNeededFilesAndFolders() {
  try {
    await createDotFolder();

    console.log(chalk.green("Creating needed files and folders..."));

    await mkdir(path.join(installationPath, "index"), {
      recursive: true,
    });

    await mkdir(path.join(installationPath, "docs"), {
      recursive: true,
    });

    await writeFile(CONFIG_PATH, defaultJsonConfig, "utf8");

    // Copy version.ezdoc from source to ~/.ezdoc/
    const sourceVersion = new URL("../../version.ezdoc", import.meta.url)
      .pathname;
    const targetVersion = path.join(EZDOC_DIR, "version.ezdoc");
    if (existsSync(sourceVersion)) {
      await mkdir(EZDOC_DIR, { recursive: true });
      await copyFile(sourceVersion, targetVersion);
    }

    console.log(chalk.green("Created needed folders and files!"));
  } catch (err) {
    console.error(err);
  }
}

export async function Install(choice: string) {
  const answer = choice.toLowerCase();

  if (answer === "y") {
    await createNeededFilesAndFolders();
    console.log(chalk.green("Installation complete!"));
  } else if (answer === "n") {
    console.log(chalk.yellow("Installation cancelled."));
  } else {
    console.log(chalk.red("Please answer with y or n."));
  }
}
