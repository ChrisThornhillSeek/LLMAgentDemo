import fs from "node:fs";
import path from "node:path";
import { PDFParse } from "pdf-parse";

export interface Chunk {
  id: number;
  text: string;
}

const WORDS_PER_CHUNK = 300;
const OVERLAP_WORDS = 50;

export async function loadAndChunk(pdfPath: string): Promise<Chunk[]> {
  const buffer = fs.readFileSync(path.resolve(pdfPath));
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  await parser.destroy();

  const words = result.text.split(/\s+/).filter((w) => w.length > 0);

  const chunks: Chunk[] = [];
  let id = 0;
  let start = 0;

  while (start < words.length) {
    const end = Math.min(start + WORDS_PER_CHUNK, words.length);
    chunks.push({ id: id++, text: words.slice(start, end).join(" ") });
    if (end === words.length) break;
    start += WORDS_PER_CHUNK - OVERLAP_WORDS;
  }

  return chunks;
}
