# Whiteboard Editor Agent — Design

Date: 2026-12-12
Status: approved in conversation, awaiting written-spec review

## 1. Goal

A standalone project that does for a whiteboard what `spreadsheet-editor` does for a workbook: the user asks a question or requests a change in a sidebar, an AI harness decides whether to look, change or answer, and agents carry it out by calling tools that **run in the browser against the live board**, with the same "agent is working" UI (sidebar timeline, floating input, on-canvas bubble and highlights, confirmations, undo).

Success means: both apps boot, the user can ask about the board, have the agent draw a diagram from a description, and have it rename/recolor/connect/move/delete existing elements with confirmation — with the same run timeline and overlays as the spreadsheet app.

### Constraints

- Lives at `d:\projects\Whiteboard-editor-agent\` with `backend/` and `frontend/`.
- **Nothing is imported from `spreadsheet-editor`** (no path imports, no shared packages, no symlinks). Logic and patterns are re-written in this repo.
- Same env variable keys and values as the spreadsheet backend/frontend (Inception Mercury, OpenRouter/Jev, telemetry). Ports differ so both projects run side by side: backend `4100`, frontend `5174`.
- Same stack: NestJS 11 + Socket.IO + zod config on the backend; Vite + React 19 + TypeScript + Redux Toolkit + HeroUI + Tailwind 4 + motion + react-markdown on the frontend.

### Scope (v1)

| | In |
|---|---|
| A. Understand the board | describe, query, search, connections, selection |
| B. Build diagrams from text | model gives nodes + edges; elkjs lays them out |
| C. Edit what's there | relabel, recolor, connect/disconnect, move into frame, delete |
| D. Organize/tidy (align, cluster, re-layout) | **Out** — later pass |

Also out: multiplayer/collaboration, auth, server-side board storage, freehand drawing by the agent, images.

## 2. Whiteboard engine

**Excalidraw** (`@excalidraw/excalidraw`, MIT). Elements are plain JSON, `convertToExcalidrawElements` builds shapes with bound labels and bound arrows from a skeleton, and `appState` (`scrollX`, `scrollY`, `zoom`) gives scene→screen geometry for overlays. Agent-created elements are tagged via `customData: { agentRunId }`.

**Layout: elkjs** (`elk.bundled.js`, no worker, async). Layered algorithm, direction `RIGHT`/`DOWN`, orthogonal edge routing; result coordinates are fed to the skeleton builder.

## 3. Architecture

```
Whiteboard-editor-agent/
  docs/specs/
  backend/
    src/main.ts, app.module.ts
    src/config/        env.schema.ts (zod), app-config.service.ts, config.module.ts — only place reading process.env
    src/core/health/   GET /health
    src/core/http/     request logger middleware
    src/shared/        AppError, toErrorMessage, truncateValue
    src/telemetry/     TelemetryService (jsonl), GET /telemetry/tools, GET /telemetry/runs
    src/agent/
      agent.module.ts
      socket.service.ts       gateway, session↔socket, executeTool, confirmations
      llm.service.ts          Mercury chat() + Jev decide() via plain fetch
      agent.service.ts        run(): decide → act → observe loop, runTool, checkWrite
      tools.ts                tool JSON schemas, WRITE_TOOLS, planWrite, slimResult
      agents-config/analyst.config.ts, editor.config.ts
      types/agent.types.ts, agent.events.ts, agent.errors.ts
  frontend/
    src/api/                  BASE_URL, queryClient, health
    src/store/                configureStore + typed hooks
    src/features/whiteboard/
      components/WhiteboardEditor.tsx   Excalidraw mount, API handle, theme
      lib/board-store.ts                IndexedDB autosave/load, import/export .excalidraw
      mock/demo-board.ts                first-visit board
      store/board.slice.ts              board name, save state
      tools/board-tools/<domain>/*.tools.ts + index.ts barrels
      tools/utils/                      scene index, label resolution, text normalize, bounds, elk layout
    src/features/agent/                 engine, socket, persist, selection, tool-labels, tool-views,
                                        board-position (scene→screen), slice, components
    src/features/topbar/, settings/
```

### Environment

Backend `.env` (copied keys and values from the spreadsheet backend; only `PORT` changes):

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4100` | HTTP + WebSocket (`SERVER_PORT` overrides) |
| `INCEPTION_API_KEY` | — | Required for any run (`LLM_NOT_CONFIGURED` otherwise) |
| `INCEPTION_MODEL` | `mercury-2` | |
| `INCEPTION_MAX_TOKENS` | `4096` | |
| `OPENROUTER_API_KEY` | — | Jev routing; absent → analyse → edit → answer fallback |
| `JEV_MODEL` | `typesafe/jev-1.14` | |
| `TELEMETRY_ENABLED` | `true` | |

Frontend `.env`: `VITE_BACKEND_BASE_URL=http://localhost:4100`. Vite dev port `5174`. Backend CORS allows the frontend origin.

## 4. The harness (backend)

Copied in behaviour from the spreadsheet backend, re-written here.

**An agent is a config**: `{ name, systemPrompt, tools, maxIterations: 8 }`; one shared loop.

**Decide → act → observe.** Before each step Jev answers one typed choice `analyse | edit | answer` with yes/no flags `wants_change` and `follow_up`, given the request, last 3 chat turns and `steps_so_far` (agent, report, elementsChanged).

Guards (identical rules):
- `wants_change ≥ 0.6` and editor hasn't run → `answer` overruled (`analyse` if nothing ran, else `edit`).
- Confidence < 0.55 → `analyse` if nothing ran, else `answer`.
- After the editor runs, rules decide: declined write → end (`user_declined`); else end (`change_done`) unless `follow_up ≥ 0.5`, then Jev chooses `analyse | answer` only.
- Same agent twice in a row ends; `MAX_STEPS = 4`.
- Jev unavailable → `analyse → edit → answer`.
- `answer` before any step → analyst replies alone.

**Loop per agent:** thinking ping → Mercury call with the agent's tools → no tool calls = final text; else run each tool call, always answering every `tool_call` with a `tool` message. Iterations exhausted → one tool-less call (`exhausted: true`). Tool results truncated to 4,000 chars; past ~120k chars of context older tool results are elided (last 6 kept).

**`runTool` guards:** tool must be in the agent's config; identical repeat call refused; identical retry of a failed call refused; a tool failing 2 times in a loop is switched off; failures return `Error: …` text to the model.

**Messages per step:** system prompt → browser-sent history (≤10 turns, answers cut to 2,000 chars) → question + attached elements ("(Elements I selected for context: el_ab12 "Auth Service", …)") + earlier step reports ("Done so far in this request") + for the editor, the analyst's found elements ("Elements found on the board…", last 5 lookups, with a warning when a result was cut short).

**Cancel:** per-run `AbortController`; in-flight fetch aborted; tool calls in the browser finish or hit the 15 s timeout.

`AgentService.run` never throws; every run ends with exactly one `agent.run.result`.

## 5. Tools

All ids the model sees are the board's element ids shortened to a stable 8-char alias (`el_1a2b3c4d`), mapped back in the browser. Labels are the bound text of a container, or the text of a text element. The model never sees or gives coordinates, except `slimResult` may keep a coarse `{w,h}` size.

### Read (analyst + editor)

| Tool | Args | Result |
|---|---|---|
| `describe_board` | — | counts by type, frames `[{id,name,count}]`, elements `[{id,type,label,frame,color}]` (shapes, stickies, text; arrows counted not listed; capped at 80 with "+N more"), connection count |
| `query_elements` | `{ type?, text?: string \| string[], match?: contains\|equals, color?, inFrame?, connectedTo?, limit? }` | `{ total, elements:[{id,type,label,frame}] }`; dash/case-tolerant text match; empty exact match → suggestions of near labels |
| `find_text` | `{ text }` | `[{ id, type, label }]` |
| `get_connections` | `{ element: id \| label }` | `{ element, outgoing:[{arrowId,to,label}], incoming:[…] }` |
| `read_elements` | `{ ids: string[] }` (≤ 30) | full detail: type, label, style (stroke, background, fill, stroke width), size, frame, bound elements |
| `get_selection` | — | currently selected elements (same shape as query result) |

### Write (editor only) — `WRITE_TOOLS`

Rule: **creating runs directly; changing or removing existing elements asks first.**

| Tool | Args | Browser effect | Confirm |
|---|---|---|---|
| `create_diagram` | `{ nodes:[{id,label,shape?: rectangle\|ellipse\|diamond\|sticky}], edges:[{from,to,label?}], direction?: right\|down, frame?: string, near?: elementId }` | elk layout; placed in empty space right of the board's content, or beside `near`; edges may reference existing element ids; optional new frame around it | No |
| `connect` | `{ from, to, label? }` | bound arrow between two existing elements | No |
| `update_elements` | `{ updates:[{ id, label?, strokeColor?, backgroundColor? }] }` | mutate in place | Yes — before → after per element |
| `move_into_frame` | `{ ids, frame: existing id \| new name }` | creates frame if needed, sets `frameId`, moves elements inside bounds | Yes |
| `disconnect` | `{ from, to }` | deletes arrows between them | Yes |
| `delete_elements` | `{ ids }` | deletes elements + bound text + arrows left dangling | Always, per element, approve some or all |

**`planWrite`** (backend) validates before anything reaches the browser: ids non-empty and unique, ≤ 40 nodes and ≤ 80 edges per diagram, node ids unique, edges reference a node id or an `el_` id, colors are `#rrggbb` or one of a fixed named palette (mapped to Excalidraw's palette), at least one field per update. Returns `{ browserTool, browserArgs }`.

**`checkWrite`**: for confirming tools, a silent `read_elements` on the targets first (refuses unknown ids with a clear error), then `confirmation-request { id, tool, args, description, items:[{ id, label, before?, after? }] }`, wait up to 2 minutes; timeout/cancel/decline = no. Partial approval returns the allowed item indexes; the write runs on those only. Decline → `CONFIRMATION_REJECTED`, model told not to retry.

Successful writes report `changedElementIds` and `elementsChanged`, summed in `metrics.elementsChanged` (drives Undo).

**`slimResult`** strips coordinates, versions, seeds and raw Excalidraw fields, and adds a note when a list was cut short.

### Agents

- **analyst**: `describe_board`, `query_elements`, `find_text`, `get_connections`, `read_elements`, `get_selection`. Prompt: look with `describe_board` first, use `query_elements`/`get_connections` rather than reasoning over the full list, answer with the element labels it relied on, and when a change is requested end with the exact element ids it applies to.
- **editor**: `describe_board`, `query_elements`, `get_connections`, `read_elements` + all write tools. Prompt: describe structure, never coordinates; one `create_diagram` call per diagram with every node and edge; act on listed found elements directly; every delete in one call; change only what was asked; answer in 1–2 sentences of what changed.

## 6. Wire contract

Same event names as the spreadsheet harness (`types/agent.events.ts`); every `agent.run.*` payload carries `runId`, `seq`, `ts`, and events are addressed to the session.

| Dir | Event | Payload |
|---|---|---|
| in | `register-frontend` | `{ sessionId }` |
| out | `agent.run.active` | `{ runId \| null }` |
| in | `agent.run` | `{ prompt, selections?: [{ id, label? }] (≤ 50), history?: [{ prompt, answer }] (≤ 10) }` |
| in | `agent.cancel` | `{ runId }` → `agent.cancel.ack { runId, cancelled }` |
| in | `agent.feedback` | `{ runId, action: 'undo' }` |
| out | `agent.run.started` | `{ prompt, startedAt, selections }` |
| out | `agent.run.route` | `{ route, agents, confidence \| null, fallback }` |
| out | `agent.run.thinking` | `{ agent, iteration, text }` |
| out | `agent.run.task.started` | `{ taskId, agent, iteration, tool, args, kind: read\|write, targetIds?, description }` |
| out | `agent.run.task.completed` | `{ taskId, success, durationMs, resultSummary?, changedElementIds?, elementsChanged?, error?, errorCode? }` |
| out | `confirmation-request` | `{ id, tool, args, description, items }` → in `confirmation-accepted { id, items? }` / `confirmation-rejected { id }` |
| out | `agent.run.result` | `{ status, finalAnswer, metrics, exhausted?, error?, errorCode? }` |
| out | `tool-call` | `{ id, name, args }` (id = taskId) |
| in | `tool-result` | `{ id, result }`, failure as `{ error }` |

`metrics`: `{ iterations, llmCalls, toolCalls, totalTokens, durationMs, elementsChanged }`.

## 7. Frontend

### Engine

`lib/engine.ts` is the only module that knows event names. It maps every event to `agent.slice` actions, runs `tool-call`s through the board tool registry against the live Excalidraw API, emits `tool-result`, builds rich result views (`tool-views.ts`) from the full browser-side result and attaches them when `task.completed` arrives. Exposes `startRun`, `stopRun`, `newChat`, `answerConfirmation`, `undoRun`.

**Undo:** before each write the engine records the prior version of every element that write touches (first record per id wins for the run). Undo restores those versions, marks elements the run created as deleted, leaves every other element (including edits the user made after the run) untouched, and sends `agent.feedback`.

**Persistence:** chat history + in-progress run in localStorage (same as spreadsheet); board in IndexedDB (debounced 500 ms on change). Reload during a run reconciles via `agent.run.active`.

### Board tools (browser)

Pure core functions `(elements, args) → result | { elements, changedIds }` in `tools/board-tools/<domain>/` (`discovery`, `searching`, `connections`, `selection`, `diagram`, `editing`), each wrapped by a thin handler that reads from / writes to the Excalidraw API. Shared utils: scene index (by id, alias, label, bound text, frame membership, arrow bindings), text normalization, bounds, empty-space finder, elk layout.

### UI

- **Top bar**: board name (editable), save state, theme toggle, sidebar toggle, import/export `.excalidraw`.
- **Canvas**: Excalidraw full-bleed, theme follows the app; demo board on first visit ("Checkout service" architecture + a small sticky-note retro).
- **Sidebar (RunLedger)**: resizable (persisted width), question + context pills, steps header ("Analyst → Editor"), reasoning, tool timeline with friendly labels and mini views (chips of element labels, small tables), confirmation card, markdown answer, ask field, New chat, Undo.
- **Overlay (AgentOverlay)**: working highlight around targeted elements' bounding boxes (subtle for reads, accent for writes, warning while confirming), tracking pan/zoom; new elements flash and the view scrolls to them; answer bubble anchored near the involved elements while working, docked above the input once answered.
- **Composer**: floating launcher/input; current Excalidraw selection becomes an attachable pill ("3 elements: Auth, DB, …").
- **ConfirmationCard**: affected elements with before → after; hovering a row highlights that element; approve some or all.

All copy uses friendly tool labels; raw tool names and raw errors never reach the UI.

## 8. Error handling

- Missing `INCEPTION_API_KEY` → run fails `LLM_NOT_CONFIGURED` with a readable message.
- No socket for session → `NO_SESSION`; second concurrent run → `RUN_IN_PROGRESS`.
- Tool timeout (15 s) / browser error → `Error: …` to the model, task marked failed, run continues.
- Invalid write args → refused by `planWrite` with a specific reason the model can fix; recorded as `refused` in telemetry.
- Excalidraw API not ready when a tool arrives → tool error "board not ready".
- Telemetry write failure → warning log only. Telemetry never stores labels, text or questions: text becomes its length, element sets become counts; board shape = element counts by type + frame count + hash of the board id.

## 9. Testing

- **Backend (jest):** `planWrite` validation per tool, `slimResult`, decide guards (wants-change override, low confidence, post-editor rules, Jev fallback), loop invariants (one `result`, every tool_call answered, repeat refusal) with mocked LLM and socket.
- **Frontend (vitest, added for this project):** pure tool cores on fixture scenes — `describe_board`, `query_elements` (list values, dash tolerance, suggestions), `get_connections`, `create_diagram` layout (no overlaps, edges bound, placed in empty space), `delete_elements` cascade, alias mapping.
- **Gates:** `tsc --noEmit`, lint, `npm test`, `npm run build` in both apps; backend booted once to catch Nest DI errors.
- **End-to-end (manual, in browser):** "summarize this board", "which services talk to the payments DB?", "draw a login flowchart", "rename Auth to Identity and make it green", "connect Cache to API", "delete the cache box" (confirm + decline paths), Undo, cancel mid-run, reload mid-run.
