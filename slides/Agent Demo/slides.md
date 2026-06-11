---
theme: seriph
background: https://cover.sli.dev
title: LLM Agent Demo
info: |
  ## Medical Clinic Booking Agent
  A walkthrough of the system design and implementation.
class: text-center
drawings:
  persist: false
transition: slide-left
comark: true
---

# LLM Agent Demo

### Medical Clinic Booking Assistant

<div class="mt-8 text-lg opacity-70">
  AWS Bedrock · Tool Use · RAG · TypeScript
</div>

<div @click="$slidev.nav.next" class="mt-12 py-1" hover:bg="white op-10">
  Press Space to continue <carbon:arrow-right />
</div>

<!--
This demo shows how to wire a conversational LLM to real tools using the AWS Bedrock Converse API.
-->

---
transition: fade-out
---

# Table of Contents

<div class="grid grid-cols-2 gap-8 mt-6">

<div>

### System Design
- System overview & architecture
- Component diagram
- Request lifecycle

</div>

<div>

### Implementation
- Tools — GP roster & availability
- RAG — chronic conditions manual
- Agent loop — Bedrock Converse API
- Chat API — Express route

</div>

</div>

---
layout: center
---

# System Overview

<div class="text-center opacity-70 mb-6">
  A clinic receptionist chatbot that books appointments by reasoning over live data and a medical knowledge base
</div>

```mermaid {scale: 0.52}
graph LR
    User["🧑 Patient\n(Browser)"]
    Chat["Chat UI\n(HTML/JS)"]
    API["Express API\n/api/chat"]
    Agent["Agent Loop\nsrc/routes/chat.ts"]
    Bedrock["AWS Bedrock\nClaude Haiku 4.5"]
    Tools["Tool Dispatcher\nsrc/agent/tools.ts"]
    GP["GP Data\nsrc/data/gps.ts"]
    Avail["Availability\nsrc/data/availability.ts"]
    RAG["RAG Index\nsrc/rag/index.ts"]
    PDF["Chronic Conditions\nManual (PDF)"]

    User --> Chat
    Chat -->|POST /api/chat| API
    API --> Agent
    Agent -->|Converse API| Bedrock
    Bedrock -->|tool_use| Agent
    Agent --> Tools
    Tools --> GP
    Tools --> Avail
    Tools --> RAG
    RAG --> PDF
    Bedrock -->|end_turn| Agent
    Agent -->|reply| API
    API --> Chat
```

<!--
The key insight: the LLM drives the loop. It decides when to call tools and when it has enough to answer.
-->

---

# Components at a Glance

<div class="grid grid-cols-3 gap-4 mt-4 text-sm">

<div class="p-4 rounded-lg border border-blue-400/30 bg-blue-400/5">

### AWS Bedrock
**Claude Haiku 4.5** via the Converse API

- Stateless — all history is passed per call
- Returns `end_turn` or `tool_use`
- Model ID set via `BEDROCK_MODEL_ID` env var
- Region: `ap-southeast-2`

</div>

<div class="p-4 rounded-lg border border-green-400/30 bg-green-400/5">

### Tools (3 tools)
Registered with the model as JSON Schema

- `list_gps` — returns clinic roster
- `get_gp_availability` — today's slots for a GP
- `search_medical_manual` — RAG lookup

</div>

<div class="p-4 rounded-lg border border-purple-400/30 bg-purple-400/5">

### RAG Index
TF-IDF over a PDF, built once at startup

- PDF → words → 300-word chunks, 50-word overlap
- `build()` computes TF and IDF maps
- `query()` returns top-3 scored chunks
- Lazy singleton — initialised on first use

</div>

</div>

---

# Request Lifecycle

<div class="mt-2">

```mermaid {scale: 0.5}
sequenceDiagram
    participant U as Patient
    participant E as Express
    participant L as Agent Loop
    participant B as Bedrock
    participant T as Tool Dispatcher

    U->>E: POST /api/chat { message, history }
    E->>L: messages array (last 40)
    loop Until end_turn or max 10 iterations
        L->>B: ConverseCommand (messages + tools + system)
        alt stopReason = tool_use
            B-->>L: assistant message with toolUse blocks
            L->>T: dispatchTool(name, input)
            T-->>L: JSON result string
            L->>L: append toolResult message
        else stopReason = end_turn
            B-->>L: assistant text reply
            L-->>E: reply text
        end
    end
    E-->>U: { reply }
```

</div>

<!--
The loop pattern is key: we keep calling Bedrock until it stops requesting tools.
History is rebuilt each time by appending tool results as "user" messages — that's how the Converse API works.
-->

---
layout: two-cols
layoutClass: gap-8
---

# Tools — Definition

Tools are described to the model as JSON Schema. The model decides which to call.

```ts {all|6-18|19-35|36-57} {maxHeight:'340px'}
// src/agent/tools.ts
export const CLINIC_TOOLS: Tool[] = [
  {
    toolSpec: {
      name: "list_gps",
      description: "List all GPs at the clinic with their specialities.",
      inputSchema: {
        json: {
          type: "object",
          properties: {},
          required: [],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "get_gp_availability",
      description: "Get the available appointment slots for a specific GP today.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            gp_id: {
              type: "string",
              description: "The ID of the GP, e.g. gp-001",
            },
          },
          required: ["gp_id"],
        },
      },
    },
  },
  {
    toolSpec: {
      name: "search_medical_manual",
      description:
        "Search the clinic's chronic conditions manual for information about a medical condition.",
      inputSchema: {
        json: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The condition or symptoms to look up",
            },
          },
          required: ["query"],
        },
      },
    },
  },
];
```

::right::

# Tools — Dispatch

Each tool name maps to a handler. Results go back as JSON strings.

```ts {all|1-4|5-14|15-22} {maxHeight:'340px'}
export async function dispatchTool(
  toolName: string,
  toolInput: Record<string, unknown>
): Promise<string> {
  if (toolName === "list_gps") {
    return JSON.stringify(GP_LIST);
  }

  if (toolName === "get_gp_availability") {
    const gpId = typeof toolInput.gp_id === "string"
      ? toolInput.gp_id : null;
    if (!gpId) return JSON.stringify({ error: "Missing gp_id" });
    return JSON.stringify(generateAvailability(gpId));
  }

  if (toolName === "search_medical_manual") {
    const query = typeof toolInput.query === "string"
      ? toolInput.query : "";
    if (!query) return JSON.stringify({ error: "Missing query" });
    return await ragIndex.searchManual(query);
  }

  return JSON.stringify({ error: "Unknown tool: " + toolName });
}
```

<!--
The dispatcher is a simple switch. Tools return plain JSON strings — the model reads them as text.
-->

---
layout: two-cols
layoutClass: gap-8
---

# RAG — Loading & Chunking

The PDF is loaded once at startup and split into overlapping word chunks.

```ts {all|3-4|12-30} {maxHeight:'340px'}
// src/rag/pdfLoader.ts
const WORDS_PER_CHUNK = 300;
const OVERLAP_WORDS = 50;

export async function loadAndChunk(
  pdfPath: string
): Promise<Chunk[]> {
  const buffer = fs.readFileSync(path.resolve(pdfPath));
  const parser = new PDFParse({ data: buffer });
  const result = await parser.getText();
  await parser.destroy();

  const words = result.text
    .split(/\s+/)
    .filter((w) => w.length > 0);

  const chunks: Chunk[] = [];
  let id = 0;
  let start = 0;

  while (start < words.length) {
    const end = Math.min(
      start + WORDS_PER_CHUNK,
      words.length
    );
    chunks.push({
      id: id++,
      text: words.slice(start, end).join(" ")
    });
    if (end === words.length) break;
    start += WORDS_PER_CHUNK - OVERLAP_WORDS;
  }

  return chunks;
}
```

::right::

# RAG — Term Frequency-Inverse Document Frequency (TF-IDF) Index

Chunks are indexed at build time; queries score each chunk at runtime.

```ts {all|3-8|10-16|18-28} {maxHeight:'340px'}
// src/rag/tfidf.ts
export class TfIdfIndex {
  build(chunks: Chunk[]): void {
    // compute per-chunk term frequency
    this.indexed = chunks.map((chunk) => {
      const tokens = tokenise(chunk.text);
      const tf = new Map<string, number>();
      for (const t of tokens)
        tf.set(t, (tf.get(t) ?? 0) + 1 / tokens.length);
      return { chunk, tf };
    });

    // compute inverse document frequency
    const df = new Map<string, number>();
    for (const { tf } of this.indexed)
      for (const term of tf.keys())
        df.set(term, (df.get(term) ?? 0) + 1);

    this.idf = new Map(
      [...df.entries()].map(([term, count]) => [
        term,
        Math.log(docCount / count),
      ])
    );
  }

  query(queryText: string, topK = 3): Chunk[] {
    const queryTokens = tokenise(queryText);
    const scores = this.indexed.map(({ chunk, tf }) => {
      let score = 0;
      for (const token of queryTokens)
        score += (tf.get(token) ?? 0) * (this.idf.get(token) ?? 0);
      return { chunk, score };
    });
    return scores
      .sort((a, b) => b.score - a.score)
      .slice(0, topK)
      .map((s) => s.chunk);
  }
}
```

<!--
TF-IDF: term frequency normalised by length, multiplied by log(N/df).
Top-3 chunks are joined and returned to the model as raw text.
-->

---

# RAG — Singleton & Warm Start

The index is built once when the server starts, not on the first request.

```ts {all|8-16|18-24|27}
// src/rag/index.ts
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
    await this.initialise();           // idempotent guard
    const results = this.index.query(query, TOP_K);
    return results.map((c) => c.text).join("\n\n---\n\n");
  }
}

export const ragIndex = new RagIndex();  // module-level singleton
```

```ts {3}
// src/server.ts — warm the index before handling requests
app.listen(PORT, async () => {
  await ragIndex.initialise();
});
```

---

# Agent Loop — Bedrock Converse

The loop runs until the model signals `end_turn` or we hit the iteration cap.

```ts {all|7-11|13-18|20-44|46-49} {maxHeight:'360px'}
// src/routes/chat.ts (core loop)
const MAX_ITERATIONS = 10;

for (let i = 0; i < MAX_ITERATIONS; i++) {
  const response = await converseWithTools(messages, CLINIC_TOOLS, SYSTEM_PROMPT);

  if (response.stopReason === "end_turn") {
    const textBlock = response.output?.message?.content
      ?.find((b) => "text" in b && b.text !== undefined);
    const reply = textBlock && "text" in textBlock ? textBlock.text ?? "" : "";
    res.json({ reply });
    return;
  }

  if (response.stopReason === "tool_use") {
    const assistantMessage = response.output?.message;
    if (!assistantMessage) break;
    messages.push(assistantMessage);   // keep the assistant's tool request in history

    const toolUseBlocks = assistantMessage.content
      ?.filter((b): b is ContentBlock & { toolUse: ToolUseBlock & { toolUseId: string } } =>
        "toolUse" in b && b.toolUse?.toolUseId !== undefined
      ) ?? [];

    const toolResultContents = [];
    for (const block of toolUseBlocks) {
      const toolName = block.toolUse.name ?? "";
      const toolInput = (block.toolUse.input ?? {}) as Record<string, unknown>;
      const result = await dispatchTool(toolName, toolInput);
      toolResultContents.push({
        toolResult: {
          toolUseId: block.toolUse.toolUseId,
          content: [{ text: result }],
        },
      });
    }

    messages.push({ role: "user", content: toolResultContents });
    continue;   // go back to Bedrock with updated history
  }

  break;
}
```

<!--
Tool results are pushed as "user" role messages — the Converse API convention.
The assistant message containing the tool_use blocks must also be pushed before the result.
-->

---

# Agent Loop — Bedrock Client

The Converse API call is a thin wrapper. History, tools, and the system prompt are passed on every invocation.

```ts
// src/agent/bedrock.ts
import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseCommandOutput,
  Message,
  Tool,
} from "@aws-sdk/client-bedrock-runtime";

const REGION = process.env.AWS_REGION ?? "ap-southeast-2";
const MODEL_ID =
  process.env.BEDROCK_MODEL_ID ??
  "au.anthropic.claude-haiku-4-5-20251001-v1:0";

const client = new BedrockRuntimeClient({ region: REGION });

export async function converseWithTools(
  messages: Message[],
  tools: Tool[],
  systemPrompt: string
): Promise<ConverseCommandOutput> {
  const command = new ConverseCommand({
    modelId: MODEL_ID,
    messages,
    system: [{ text: systemPrompt }],
    toolConfig: { tools },
  });
  return client.send(command);
}
```

---

# System Prompt

The system prompt shapes behaviour without hard-coding logic into the application layer.

```ts {maxHeight: '200px'}
// src/routes/chat.ts
const SYSTEM_PROMPT = `You are a helpful medical clinic receptionist assistant
for City Medical Clinic. You help patients find available GP appointments.
You have access to the clinic's booking system and a chronic conditions
medical manual.

When a patient mentions a condition, symptom, or health concern, call
search_medical_manual with their condition as the query. Use the results
to identify which GP speciality best matches their needs, then recommend
the appropriate GP from the clinic.

When asked about availability or appointments, always use the available
tools to check current schedules. Be friendly and professional.`;
```

<div class="mt-4 grid grid-cols-2 gap-4 text-sm">

<div class="p-3 rounded border border-yellow-400/30 bg-yellow-400/5">

**What it instructs:**
- Always search the manual for conditions
- Match speciality from RAG results to GP list
- Check live schedules via tools

</div>

<div class="p-3 rounded border border-blue-400/30 bg-blue-400/5">

**What it leaves to the model:**
- Which tool to call first
- How many tools to call
- How to phrase the final response

</div>

</div>

---
layout: center
class: text-center
---

# Key Takeaways

<div class="grid grid-cols-3 gap-6 mt-8 text-left text-sm">

<div class="p-4 rounded-lg border border-primary/30 bg-primary/5">

### Tool Use Pattern
Define tools as JSON Schema, return results as strings. The model decides when and in what order to call them — the app just dispatches and loops.

</div>

<div class="p-4 rounded-lg border border-primary/30 bg-primary/5">

### RAG Without Embeddings
TF-IDF + chunking is enough for focused domains. No vector DB required — the whole index fits in memory and builds in milliseconds.

</div>

<div class="p-4 rounded-lg border border-primary/30 bg-primary/5">

### Stateless LLM, Stateful App
Bedrock is stateless. The Express layer owns message history, caps it at 40 turns, and rebuilds the full context on every call.

</div>

</div>
