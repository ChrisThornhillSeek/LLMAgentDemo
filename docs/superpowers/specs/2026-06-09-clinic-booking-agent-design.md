# Clinic Booking Agent — Design Spec

**Date:** 2026-06-09  
**Status:** Approved for implementation

---

## Overview

Refactor the existing Python/Flask LLM demo into a TypeScript application. The new system has two parts:

1. **Mocked Clinic API** — Express REST endpoints serving static GP data with randomly generated daily availability
2. **Agent Server** — Express endpoint that runs a conversational agent backed by AWS Bedrock (Claude Haiku via `ap-southeast-2`), with a tool that calls the clinic API

A single-page **chat UI** (plain HTML/CSS/JS) is served from the same Express server and provides a conversation interface for the user to ask about GP availability and bookings.

---

## Architecture

```
Browser (chat UI)
    │  POST /api/chat  (user messages)
    ▼
Express Server (server.ts)
    ├── GET  /api/gps               → returns list of GPs with specialities
    ├── GET  /api/gps/:id/availability  → returns slots for today (randomly generated per-request)
    └── POST /api/chat              → runs agent loop
            │
            ▼  (tool calls)
        AWS Bedrock (Claude Haiku, ap-southeast-2)
            │  tool: get_gp_availability
            ▼
        clinic API (internal HTTP calls)
```

**Single server** — the clinic API, agent endpoint, and static file serving all run in one Express process.

---

## File Structure

```
src/
  data/gps.ts         — static GP records (name, speciality, id)
  data/availability.ts — random slot generation for a given GP
  routes/clinic.ts    — Express router: GET /api/gps, GET /api/gps/:id/availability
  routes/chat.ts      — Express router: POST /api/chat (agent loop)
  agent/bedrock.ts    — AWS Bedrock client wrapper (invoke_model / converse)
  agent/tools.ts      — tool definitions and tool-call dispatch
  server.ts           — Express app wiring + static serving
public/
  index.html          — chat UI
package.json
tsconfig.json
```

---

## Data Model

### GP

```ts
interface GP {
  id: string;          // e.g. "gp-001"
  name: string;        // e.g. "Dr Sarah Chen"
  speciality: string;  // e.g. "General Practice", "Sports Medicine", "Women's Health"
}
```

### Availability Slot

```ts
interface Slot {
  time: string;    // e.g. "09:00", "09:30"
  available: boolean;
}

interface DayAvailability {
  gpId: string;
  date: string;    // today's ISO date, e.g. "2026-06-09"
  slots: Slot[];   // 30-min slots 09:00–17:00, ~50% randomly available
}
```

### GP list (static, hardcoded)

5 GPs covering different specialities:
- Dr Sarah Chen — General Practice
- Dr James Nguyen — Sports Medicine  
- Dr Priya Patel — Women's Health
- Dr Michael Torres — Chronic Disease Management
- Dr Emily Walsh — Mental Health

---

## Clinic API

| Endpoint | Method | Response |
|---|---|---|
| `/api/gps` | GET | `GP[]` |
| `/api/gps/:id/availability` | GET | `DayAvailability` |

- Availability is **generated fresh on each request** (random seed not pinned — caller gets different data each time, simulating real-world variability)
- Returns 404 JSON `{ error: "GP not found" }` for unknown `:id`

---

## Agent

### Bedrock integration

Use `@aws-sdk/client-bedrock-runtime` with the **Converse API** (`ConverseCommand`). Model: `au.anthropic.claude-haiku-4-5-20251001-v1:0`, region `ap-southeast-2`.

### System prompt

```
You are a helpful medical clinic receptionist assistant for City Medical Clinic.
You help patients find available GP appointments. You have access to the clinic's
booking system. When asked about availability or appointments, always use the
available tools to check current schedules. Be friendly and professional.
```

### Tool: `get_gp_availability`

**Description:** Get the available appointment slots for a specific GP today.  
**Input:** `{ gp_id: string }`  
**Behaviour:** Makes an internal HTTP call to `GET /api/gps/:id/availability` and returns the result as a JSON string.

Also expose `list_gps` tool:  
**Description:** List all GPs at the clinic with their specialities.  
**Input:** `{}` (no parameters)  
**Behaviour:** Makes an internal HTTP call to `GET /api/gps`.

### Agent loop

1. Receive user message and conversation history
2. Call `ConverseCommand` with tools defined
3. If response is `tool_use` → dispatch the tool → append tool result → repeat from step 2
4. If response is `end_turn` → return assistant text to caller
5. Max 10 iterations (prevent infinite loops)

### Chat API

`POST /api/chat`  
Request body: `{ message: string, history: ConversationTurn[] }`  
Response: `{ reply: string }`

`ConversationTurn`: `{ role: "user" | "assistant", content: string }`

---

## Chat UI

Single HTML file at `public/index.html`. No frameworks, no build step.

- Chat window with message bubbles (user right, assistant left)
- Text input + send button at bottom
- Send on Enter (shift+enter for newline)
- Loading indicator while waiting for agent
- Conversation history maintained in JS memory (sent with each request)
- Clean, minimal styling — medical/professional feel (whites, blues)

---

## Configuration

All config via environment variables with sensible defaults:

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | Server port |
| `AWS_REGION` | `ap-southeast-2` | Bedrock region |
| `BEDROCK_MODEL_ID` | `au.anthropic.claude-haiku-4-5-20251001-v1:0` | Model |

AWS credentials from environment (standard boto/SDK chain: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN` or instance/profile).

---

## What Is NOT Included

- No actual booking persistence (tool only reads availability, does not book)
- No authentication
- No database
- No guardrails (the Python version used a guardrail ID — not ported)
- No tests (demo/sandbox project)
