// src/types/index.ts

export interface Config {
  model: string;
  embedModel: string;
  chunkSize: number;
  chunkOverlap: number; // ← ekle
  embeddingConcurrency: number; // ← ekle
  topK: number;
  memoryPath: string;
  indexPath: string;
  apiMode: boolean;
  docsPath: string;
  ChromaDbUrl: string;
  ollamaHost: string;
  autoCheck: boolean;
}

export interface Message {
  role: "user" | "assistant";
  content: string;
  timestamp: number;
}

export interface Memory {
  messages: Message[];
  createdAt: number;
  updatedAt: number;
}

export interface DocumentChunk {
  id: string;
  content: string;
  filePath: string;
  fileType: "md" | "pdf" | "html";
  chunkIndex: number;
}

export interface QueryResult {
  chunk: DocumentChunk;
  score: number;
}
