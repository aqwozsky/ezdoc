// src/core/retriever.ts

import { ChromaClient } from "chromadb";
import type { Collection } from "chromadb";
import type { DocumentChunk, QueryResult } from "../types/index.js";
import type { EmbeddedChunk } from "./embedder.js";
import { loadConfig } from "../utils/config.js";

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------

function parseChromaUrl(url: string): { host: string; port: number } {
  try {
    const u = new URL(url);
    return { host: u.hostname, port: parseInt(u.port) || 8000 };
  } catch {
    return { host: "localhost", port: 8000 };
  }
}

const config = loadConfig();
const chromaUrl = parseChromaUrl(config.ChromaDbUrl);

const chroma = new ChromaClient({
  host: chromaUrl.host,
  port: chromaUrl.port,
});

const COLLECTION_NAME = "ezdoc";

// Dummy embedding function — we supply our own embeddings from Ollama.
// This suppresses ChromaDB's "DefaultEmbeddingFunction" warning.
const noopEmbedding = {
  generate: () => Promise.resolve([] as number[][]),
};

async function getCollection(): Promise<Collection> {
  return chroma.getOrCreateCollection({
    name: COLLECTION_NAME,
    metadata: { "hnsw:space": "cosine" },
    embeddingFunction: noopEmbedding as any,
  });
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

export async function storeChunks(chunks: EmbeddedChunk[]): Promise<void> {
  if (chunks.length === 0) return;

  const collection = await getCollection();

  const ids = chunks.map((c) => c.chunk.id);
  const embeddings = chunks.map((c) => c.embedding);
  const documents = chunks.map((c) => c.chunk.content);
  const metadatas = chunks.map((c) => ({
    filePath: c.chunk.filePath,
    fileType: c.chunk.fileType,
    chunkIndex: c.chunk.chunkIndex,
  }));

  await collection.upsert({ ids, embeddings, documents, metadatas });
}

// ---------------------------------------------------------------------------
// Query
// ---------------------------------------------------------------------------

export async function queryChunks(
  embedding: number[],
  topK?: number,
): Promise<QueryResult[]> {
  const config = loadConfig();
  const collection = await getCollection();

  const results = await collection.query({
    queryEmbeddings: [embedding],
    nResults: topK ?? config.topK,
  });

  const ids = results.ids[0] ?? [];
  const documents = results.documents[0] ?? [];
  const metadatas = results.metadatas[0] ?? [];
  const distances = results.distances?.[0] ?? [];

  return ids.map((id, i) => {
    const meta = metadatas[i] ?? {};
    const chunk: DocumentChunk = {
      id,
      content: documents[i] ?? "",
      filePath: (meta["filePath"] as string) ?? "",
      fileType: (meta["fileType"] as DocumentChunk["fileType"]) ?? "md",
      chunkIndex: (meta["chunkIndex"] as number) ?? 0,
    };
    const distance = distances[i] ?? 1;
    return { chunk, score: 1 - distance };
  });
}

// ---------------------------------------------------------------------------
// Management
// ---------------------------------------------------------------------------

export async function clearIndex(): Promise<void> {
  try {
    await chroma.deleteCollection({ name: COLLECTION_NAME });
  } catch {
    // Collection didn't exist — ignore
  }
}

export async function getIndexStats(): Promise<{
  count: number;
  name: string;
}> {
  const collection = await getCollection();
  const count = await collection.count();
  return { count, name: COLLECTION_NAME };
}
