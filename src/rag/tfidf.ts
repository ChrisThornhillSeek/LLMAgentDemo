import { Chunk } from "./pdfLoader";

function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

interface IndexedChunk {
  chunk: Chunk;
  tf: Map<string, number>;
}

export class TfIdfIndex {
  private indexed: IndexedChunk[] = [];
  private idf: Map<string, number> = new Map();

  build(chunks: Chunk[]): void {
    this.indexed = chunks.map((chunk) => {
      const tokens = tokenise(chunk.text);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1 / tokens.length);
      return { chunk, tf };
    });

    const docCount = chunks.length;
    const df = new Map<string, number>();
    for (const { tf } of this.indexed) {
      for (const term of tf.keys()) df.set(term, (df.get(term) ?? 0) + 1);
    }
    this.idf = new Map(
      [...df.entries()].map(([term, count]) => [term, Math.log(docCount / count)])
    );
  }

  query(queryText: string, topK = 3): Chunk[] {
    const queryTokens = tokenise(queryText);

    const scores = this.indexed.map(({ chunk, tf }) => {
      let score = 0;
      for (const token of queryTokens) {
        const tfVal = tf.get(token) ?? 0;
        const idfVal = this.idf.get(token) ?? 0;
        score += tfVal * idfVal;
      }
      return { chunk, score };
    });

    return scores
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((s) => s.chunk);
  }
}
