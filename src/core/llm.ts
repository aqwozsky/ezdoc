// src/core/llm.ts

import { Ollama } from "ollama";
import type { Message } from "../types/index.js";
import { loadConfig } from "../utils/config.js";
import chalk from "chalk";

const config = loadConfig();

const ollama = new Ollama({ host: config.ollamaHost });

export async function askLLM(
  question: string,
  context: string,
  history: Message[],
): Promise<string> {
  const systemPrompt = `You are a helpful documentation assistant.
Answer the user's question based ONLY on the provided documentation context.
If the answer is not in the context, say "I couldn't find this in the documentation."
Be concise and precise.

Documentation context:
${context}`;

  const messages = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user" as const, content: question },
  ];

  const response = await ollama.chat({
    model: config.model,
    messages,
    stream: false,
  });

  return response.message.content;
}

export async function userHasModel(modelName: String): Promise<boolean> {
  const list = await ollama.list();
  return list.models.some((m) => m.name.startsWith(modelName.toString()));
}

export async function streamAskLLM(
  question: string,
  context: string,
  history: Message[],
  onChunk: (chunk: string) => void,
  modelOverride?: string,
): Promise<string> {
  const systemPrompt = `You are a helpful documentation assistant.
Answer the user's question based ONLY on the provided documentation context.
If the answer is not in the context, say "I couldn't find this in the documentation."
Be concise and precise.

Documentation context:
${context}`;

  const messages = [
    { role: "system" as const, content: systemPrompt },
    ...history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user" as const, content: question },
  ];
  // Checks if modeloverride is true and user has the model
  if (modelOverride) {
    const hasmodel = await userHasModel(modelOverride.toString());
    if (!hasmodel) {
      console.log(
        chalk.red(
          `You don't have the ${modelOverride}. You can try using: ollama pull ${modelOverride}`,
        ),
      );
      process.exit(1);
    }
  }

  const stream = await ollama.chat({
    model: modelOverride?.toString() ?? config.model.toString(),
    messages,
    stream: true,
  });

  let fullResponse = "";

  for await (const chunk of stream) {
    const text = chunk.message.content;
    fullResponse += text;
    onChunk(text);
  }

  return fullResponse;
}

export async function checkOllamaConnection(): Promise<boolean> {
  try {
    await ollama.list();
    return true;
  } catch {
    return false;
  }
}
