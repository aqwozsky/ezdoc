// src/core/embedder.ts

import fs from "node:fs";
import path from "node:path";
import { Ollama } from "ollama";
import type { DocumentChunk } from "../types/index.js";
import { loadConfig } from "../utils/config.js";

const config = loadConfig();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

const SUPPORTED_TYPES = ["md", "pdf", "html"] as const;
export type SupportedType = (typeof SUPPORTED_TYPES)[number];
const SUPPORTED_EXTENSIONS: readonly string[] = SUPPORTED_TYPES.map(
  (t) => `.${t}`,
);

export interface EmbeddedChunk {
  chunk: DocumentChunk;
  embedding: number[];
}

export interface IngestedFile {
  filePath: string;
  fileType: SupportedType;
  chunks: EmbeddedChunk[];
  /** Populated when the file failed to process. `chunks` will be empty. */
  error?: Error;
}

export interface IngestOptions {
  /** Max files processed in parallel. Default 2. */
  concurrency?: number;
  /** Cancel an in-flight ingest. */
  signal?: AbortSignal;
  /** Per-file progress callback. */
  onProgress?: (done: number, total: number, filePath: string) => void;
}

// ---------------------------------------------------------------------------
// Ollama client
// ---------------------------------------------------------------------------

const ollama = new Ollama({ host: config.ollamaHost });

// ---------------------------------------------------------------------------
// File readers
// ---------------------------------------------------------------------------

function readMarkdown(filePath: string): string {
  return fs.readFileSync(filePath, "utf-8");
}

const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&nbsp;": " ",
};

function readHtml(filePath: string): string {
  const raw = fs.readFileSync(filePath, "utf-8");
  // Remove script/style/head content entirely — no semantic value here.
  const cleaned = raw
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<head\b[\s\S]*?<\/head>/gi, " ");
  // Strip remaining tags.
  const noTags = cleaned.replace(/<[^>]*>/g, " ");
  // Decode the most common named entities (avoids a hard dep on html-entities).
  const decoded = noTags.replace(
    /&(?:amp|lt|gt|quot|apos|nbsp);/g,
    (m) => HTML_ENTITIES[m] ?? m,
  );
  return decoded.replace(/\s+/g, " ").trim();
}

async function readPdf(filePath: string): Promise<string> {
  const pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const buffer = fs.readFileSync(filePath);
  const uint8Array = new Uint8Array(buffer);
  const doc = await pdfjsLib.getDocument({ data: uint8Array }).promise;

  const pages: string[] = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(text);
  }

  return pages.join("\n\n");
}

async function readFile(
  filePath: string,
  fileType: SupportedType,
): Promise<string> {
  switch (fileType) {
    case "md":
      return readMarkdown(filePath);
    case "html":
      return readHtml(filePath);
    case "pdf":
      return readPdf(filePath);
  }
}

// ---------------------------------------------------------------------------
// Chunking — sentence-aware with overlap
// ---------------------------------------------------------------------------

/**
 * Split text into sentence-ish segments while preserving paragraph structure.
 * The regex is intentionally conservative: it accepts minor misclassifications
 * (e.g. "Dr. Smith" splits into two) in exchange for never losing content.
 */
function splitIntoSegments(text: string): string[] {
  const segments: string[] = [];
  for (const para of text.split(/\n\s*\n+/)) {
    const normalized = para.replace(/\s+/g, " ").trim();
    if (!normalized) continue;
    // Break on sentence-ending punctuation followed by whitespace + capital
    // (or opening quote/paren), or by end of string.
    const parts = normalized.split(/(?<=[.!?])\s+(?=[A-Z"'(])|(?<=[.!?])\s*$/);
    for (const p of parts) {
      const t = p.trim();
      if (t) segments.push(t);
    }
  }
  return segments;
}

/**
 * Greedy sentence packer.
 *
 *  - Keeps each chunk under `chunkSize` characters.
 *  - Carries up to `overlap` characters of the previous chunk's tail into the
 *    next one (snapped to the next word boundary) for retrieval continuity.
 *  - Falls back to word-level packing for any single segment larger than
 *    `chunkSize` (common for PDF output and minified HTML).
 */
function chunkText(text: string, chunkSize: number, overlap: number): string[] {
  const segments = splitIntoSegments(text);
  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (!current) return;
    chunks.push(current);
    current = "";
  };

  const takeOverlap = (): string => {
    if (overlap <= 0 || current.length <= overlap) return "";
    const tail = current.slice(-overlap);
    const spaceIdx = tail.indexOf(" ");
    return spaceIdx === -1 ? tail : tail.slice(spaceIdx + 1);
  };

  const packWords = (segment: string) => {
    const words = segment.split(/\s+/);
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > chunkSize && current) {
        const carry = takeOverlap();
        flush();
        current = carry ? `${carry} ${word}` : word;
      } else {
        current = candidate;
      }
    }
  };

  for (const seg of segments) {
    const wouldBe = current ? current.length + 1 + seg.length : seg.length;
    if (wouldBe > chunkSize && current) {
      const carry = takeOverlap();
      flush();
      current = carry ? `${carry} ${seg}` : seg;
    } else if (seg.length > chunkSize) {
      // Segment itself is too large — fall back to word packing.
      if (current) {
        const carry = takeOverlap();
        flush();
        current = carry;
      }
      packWords(seg);
    } else {
      current = current ? `${current} ${seg}` : seg;
    }
  }

  flush();
  return chunks;
}

// ---------------------------------------------------------------------------
// Concurrency limiter (tiny, dependency-free)
// ---------------------------------------------------------------------------

function createLimiter(concurrency: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    while (active < concurrency && queue.length > 0) {
      active++;
      const job = queue.shift()!;
      job();
    }
  };
  return async function run<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        task()
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
  };
}

// ---------------------------------------------------------------------------
// Config + embedding
// ---------------------------------------------------------------------------

let cachedConfig: ReturnType<typeof loadConfig> | null = null;
function getConfig() {
  return (cachedConfig ??= loadConfig());
}

/** Test hook — drop cached config so the next call reloads. */
export function _resetConfigCache() {
  cachedConfig = null;
}

async function embedOne(text: string, model: string): Promise<number[]> {
  const response = await ollama.embeddings({ model, prompt: text });
  return response.embedding;
}

export async function embedText(text: string): Promise<number[]> {
  return embedOne(text, getConfig().embedModel);
}

// ---------------------------------------------------------------------------
// File & directory processing
// ---------------------------------------------------------------------------

export function isSupportedExt(ext: string): ext is `.${SupportedType}` {
  return (SUPPORTED_EXTENSIONS as readonly string[]).includes(ext);
}

/**
 * Read, chunk, and embed a single file. Throws on read/embed failure.
 * For batch use, prefer `processFiles` or `ingestDirectory` which isolate
 * per-file errors.
 */
export async function processFile(filePath: string): Promise<EmbeddedChunk[]> {
  const config = getConfig();
  const ext = path.extname(filePath).toLowerCase();
  if (!isSupportedExt(ext)) return [];
  const fileType = ext.slice(1) as SupportedType;

  const text = await readFile(filePath, fileType);
  const chunkSize = config.chunkSize;
  const overlap = config.chunkOverlap;
  const innerConcurrency = config.embeddingConcurrency;
  const chunks = chunkText(text, chunkSize, overlap);
  if (chunks.length === 0) return [];

  const limit = createLimiter(innerConcurrency);
  return Promise.all(
    chunks.map((content, i) =>
      limit(async () => {
        const embedding = await embedOne(content, config.embedModel);
        const chunk: DocumentChunk = {
          id: `${filePath}::${i}`,
          content,
          filePath,
          fileType,
          chunkIndex: i,
        };
        return { chunk, embedding } satisfies EmbeddedChunk;
      }),
    ),
  );
}

/**
 * Process a list of files in parallel with bounded concurrency.
 * Per-file failures are isolated and surfaced via `IngestedFile.error` —
 * the overall promise never rejects because of one bad file.
 */
export async function processFiles(
  filePaths: string[],
  options: IngestOptions = {},
): Promise<IngestedFile[]> {
  const { concurrency = 2, signal, onProgress } = options;
  const total = filePaths.length;
  let done = 0;

  const limit = createLimiter(concurrency);
  return Promise.all(
    filePaths.map((filePath) =>
      limit(async (): Promise<IngestedFile> => {
        const ext = path.extname(filePath).toLowerCase();
        const fileType = ext.slice(1) as SupportedType;
        if (signal?.aborted) {
          done++;
          onProgress?.(done, total, filePath);
          return {
            filePath,
            fileType,
            chunks: [],
            error: new Error("aborted"),
          };
        }
        try {
          const chunks = await processFile(filePath);
          done++;
          onProgress?.(done, total, filePath);
          return { filePath, fileType, chunks };
        } catch (err) {
          done++;
          onProgress?.(done, total, filePath);
          return {
            filePath,
            fileType,
            chunks: [],
            error: err instanceof Error ? err : new Error(String(err)),
          };
        }
      }),
    ),
  );
}

/** Recursively collect paths of supported files under `dirPath`. */
export function scanDirectory(dirPath: string): string[] {
  const files: string[] = [];
  const walk = (dir: string): void => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // unreadable directory — skip silently
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
        continue;
      }
      if (isSupportedExt(path.extname(entry.name).toLowerCase())) {
        files.push(fullPath);
      }
    }
  };
  walk(dirPath);
  return files;
}

/** Scan a directory and ingest everything in it. */
export async function ingestDirectory(
  dirPath: string,
  options: IngestOptions = {},
): Promise<IngestedFile[]> {
  return processFiles(scanDirectory(dirPath), options);
}
