// src/utils/config.ts

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import type { Config } from "../types/index.js";

export const EZDOC_DIR = path.join(os.homedir(), ".ezdoc");
export const CONFIG_PATH = path.join(EZDOC_DIR, "config.json");

export const DEFAULT_CONFIG: Config = {
  model: "llama3",
  embedModel: "nomic-embed-text",
  chunkSize: 1024,
  chunkOverlap: 200, // ← ekle
  embeddingConcurrency: 2, // ← ekle
  topK: 8,
  memoryPath: path.join(EZDOC_DIR, "memory.json"),
  indexPath: path.join(EZDOC_DIR, "index"),
  apiMode: false,
  docsPath: path.join(EZDOC_DIR, "docs"),
  ChromaDbUrl: "http://localhost:8000",
};

export const defaultJsonConfig = JSON.stringify(
  {
    model: "llama3",
    embedModel: "nomic-embed-text",
    chunkSize: 1024,
    chunkOverlap: 200,
    embeddingConcurrency: 2,
    topK: 8,
    memoryPath: path.join(EZDOC_DIR, "memory.json"),
    indexPath: path.join(EZDOC_DIR, "index"),
    apiMode: false,
    docsPath: path.join(EZDOC_DIR, "docs"),
    ChromaDbUrl: "http://localhost:8000",
  },
  null,
  2,
);

function ensureEzdocDir(): void {
  if (!fs.existsSync(EZDOC_DIR)) {
    fs.mkdirSync(EZDOC_DIR, { recursive: true });
  }
}

export function loadConfig(): Config {
  ensureEzdocDir();

  if (!fs.existsSync(CONFIG_PATH)) {
    saveConfig(DEFAULT_CONFIG);
    return DEFAULT_CONFIG;
  }

  const raw = fs.readFileSync(CONFIG_PATH, "utf-8");
  return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as Config;
}

export function saveConfig(config: Config): void {
  ensureEzdocDir();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), "utf-8");
}

export function getEzdocDir(): string {
  return EZDOC_DIR;
}
