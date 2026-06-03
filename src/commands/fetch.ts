import path from "node:path";
import { mkdir } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";

export async function downloadDocument(
  url: string,
  outputPath: string,
): Promise<void> {
  const ext = path.extname(outputPath).toLowerCase();

  if (![".md", ".pdf", ".html"].includes(ext)) {
    throw new Error("Unsupported file format. Supported: .md, .pdf, .html");
  }

  const response = await fetch(url);

  if (!response.ok || !response.body) {
    throw new Error(`Download failed (${response.status})`);
  }

  await mkdir(path.dirname(outputPath), {
    recursive: true,
  });

  const fileStream = createWriteStream(outputPath);

  await pipeline(response.body as any, fileStream);
}
