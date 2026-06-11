import path from "node:path";
import { loadAndChunk } from "./pdfLoader";
import { TfIdfIndex } from "./tfidf";

const PDF_PATH = path.join(process.cwd(), "rag", "Chronic_Conditions_Manual.pdf");
const TOP_K = 3;

class RagIndex {
  private index = new TfIdfIndex();
  private ready = false;

  async initialise(): Promise<void> {
    if (this.ready) return;
    const chunks = await loadAndChunk(PDF_PATH);
    this.index.build(chunks);
    this.ready = true;
    console.log(`RAG index built: ${chunks.length} chunks`);
  }

  async searchManual(query: string): Promise<string> {
    await this.initialise();
    const results = this.index.query(query, TOP_K);
    return results.map((c) => c.text).join("\n\n---\n\n");
  }
}

export const ragIndex = new RagIndex();
