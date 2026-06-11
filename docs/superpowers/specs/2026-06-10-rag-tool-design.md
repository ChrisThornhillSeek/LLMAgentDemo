# RAG Tool Design — 2026-06-10

## Goal

Allow the clinic booking agent to recommend the best-suited GP based on a patient's described condition(s), using content from `rag/Chronic_Conditions_Manual.pdf` as a knowledge source.

## Approach

TF-IDF in-memory index over chunked PDF text. The model calls a `search_medical_manual` tool when it needs condition information. No vector DB, no external embedding API — pure in-process.

## Architecture

### New modules

**`src/rag/pdfLoader.ts`**
- Reads `rag/Chronic_Conditions_Manual.pdf` using `pdf-parse`
- Splits text into overlapping chunks (~300 words per chunk, 50-word overlap)
- Returns `Chunk[]` with `{ id, text }`

**`src/rag/tfidf.ts`**
- Builds TF-IDF index from chunks at construction time
- `query(text: string, topK: number): Chunk[]` scores all chunks by TF-IDF cosine similarity and returns top K
- Tokenisation: lowercase, strip punctuation, split on whitespace — no external dependency

**`src/rag/index.ts`**
- Exports a singleton `ragIndex` (lazy-initialised async on first use)
- Provides `searchManual(query: string): Promise<string>` — returns top 3 chunks joined as text

### Changed files

**`src/agent/tools.ts`**
- Adds `search_medical_manual` tool spec: input `{ query: string }`, description explains it searches the chronic conditions manual
- Adds dispatch branch that calls `ragIndex.searchManual(query)`

**`src/routes/chat.ts`**
- Extends system prompt: agent is told to call `search_medical_manual` when a patient describes a condition, and to use the results to recommend the most appropriate GP

**`src/server.ts`**
- Calls `ragIndex.initialise()` at startup so the PDF is indexed before the first request

## Data Flow

```
User message → chat route → converseWithTools loop
  → model calls search_medical_manual(query)
    → tfidf.query() scores chunks
    → top 3 chunks returned as tool result text
  → model reasons over chunks + GP list
  → model recommends GP → reply to user
```

## Dependencies

- `pdf-parse` (npm) — PDF text extraction
- `@types/pdf-parse` (npm, dev) — TypeScript types

## Constraints

- Index is rebuilt on every server restart (acceptable for one PDF)
- No persistence layer needed
- Chunks are pure text; page numbers are not tracked
- Top K defaults to 3; returned as a single concatenated string to the model
