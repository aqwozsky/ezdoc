// src/core/memory.ts

import fs from "node:fs";
import type { Memory, Message } from "../types/index.js";
import { loadConfig } from "../utils/config.js";

function loadMemory(): Memory {
  const config = loadConfig();

  if (!fs.existsSync(config.memoryPath)) {
    return {
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  const raw = fs.readFileSync(config.memoryPath, "utf-8");
  return JSON.parse(raw) as Memory;
}

function saveMemory(memory: Memory): void {
  const config = loadConfig();
  fs.writeFileSync(config.memoryPath, JSON.stringify(memory, null, 2), "utf-8");
}

export function addMessage(role: Message["role"], content: string): void {
  const memory = loadMemory();

  memory.messages.push({
    role,
    content,
    timestamp: Date.now(),
  });

  memory.updatedAt = Date.now();
  saveMemory(memory);
}

export function getMessages(): Message[] {
  return loadMemory().messages;
}

export function clearMemory(): void {
  const config = loadConfig();

  const fresh: Memory = {
    messages: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  fs.writeFileSync(config.memoryPath, JSON.stringify(fresh, null, 2), "utf-8");
}

export function getLastNMessages(n: number): Message[] {
  const messages = getMessages();
  return messages.slice(-n);
}
