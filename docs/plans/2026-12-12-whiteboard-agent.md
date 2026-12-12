# Whiteboard Editor Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build `d:\projects\Whiteboard-editor-agent` — a NestJS backend and Vite/React/Excalidraw frontend where analyst and editor agents, routed by Jev, read and change a live whiteboard through browser-executed tools, with the same harness UI as `spreadsheet-editor`.

**Architecture:** Backend runs the decide → act → observe loop (Jev picks `analyse | edit | answer`; each agent is a config driving a shared Mercury tool loop) and sends `tool-call`s over Socket.IO. The browser executes them against Excalidraw via pure tool cores (scene JSON in → result / new elements out), returns `tool-result`, and renders the run in a sidebar + canvas overlay.

**Tech Stack:** NestJS 11, Socket.IO 4, zod 4, jest 30 · Vite 8, React 19, TypeScript, Redux Toolkit, HeroUI 3, Tailwind 4, motion, react-markdown + remark-gfm, socket.io-client, `@excalidraw/excalidraw@0.18.1`, `elkjs@0.12.2`, vitest 5.

**Spec:** `docs/specs/2026-12-12-whiteboard-agent-design.md` (read it first; this plan argues from it).

## Global Constraints

- **No imports from `d:\projects\spreadsheet-editor`** — no relative paths into it, no workspace links, no copied `node_modules`. Its files are *reference reading only*; every "Port from" below means re-write here, adapted.
- Backend `PORT=4100`; frontend dev port `5174`; `VITE_BACKEND_BASE_URL=http://localhost:4100`. Backend CORS allows `http://localhost:5174`.
- Backend `.env` = spreadsheet `backend/.env` keys and values, with `PORT=4100`. `.env` files are gitignored; `.env.example` committed (same comments as the spreadsheet one).
- `process.env` read only in `backend/src/config/`. No `any`; `catch (err: unknown)` + `toErrorMessage`.
- Comments: none by default; only the *why*, 1–3 lines.
- Raw tool names and raw errors never reach UI copy; friendly labels from `tool-labels.ts`.
- The model never sees coordinates or raw Excalidraw ids — only aliases `el_` + 8 chars.
- Limits (verbatim from spec): tool timeout 15 s; confirmation wait 2 min; tool result 4,000 chars; context budget 120,000 chars, last 6 tool results kept; history ≤ 10 turns, answers cut to 2,000 chars; `MAX_STEPS = 4`; `maxIterations = 8`; tool off after 2 failures; min confidence 0.55; wants_change 0.6; follow_up 0.5; handed lookups 5; diagrams ≤ 40 nodes, ≤ 80 edges; `describe_board` ≤ 80 elements; `read_elements` ≤ 30 ids; `selections` ≤ 50.
- Commit messages: one conventional-commit line, no trailers.

## Review Focus

1. **Duplicate labels** ("API" twice) — any tool given a label instead of an id must fail with an "ambiguous: el_a (API, frame X), el_b (API)" error listing candidates, never silently pick one. Test in Task 8.
2. **Deleted / bound-text / stale elements** — Excalidraw keeps `isDeleted: true` elements and container labels as separate text elements; reads must skip deleted ones and fold bound text into its container's `label`. Writes re-check ids at execution time: ids removed by the user since the read are skipped and reported, not crashed on. Tests in Tasks 8 and 11.
3. **Empty board** — `describe_board` returns zero counts with a friendly note; `create_diagram` places at origin `(0,0)`. Tests in Tasks 9 and 10.
4. **Diagram edges to unknown ids / cycles / self-loops** — browser rejects an edge whose endpoint is neither a node id nor an existing alias (clear error naming it); cycles lay out fine; self-loops refused by `planWrite`. Tests in Tasks 4 and 10.
5. **Undo after the user kept editing** — Undo reverts only elements the run touched; a user's later edit to an untouched element survives. Test in Task 12.

---

## File Structure

```
backend/
  package.json, tsconfig*.json, nest-cli.json, eslint.config.mjs, .prettierrc, .gitignore, .env, .env.example, CLAUDE.md
  src/main.ts                     bootstrap, CORS, PORT
  src/app.module.ts
  src/config/{env.schema.ts, app-config.service.ts, config.module.ts, index.ts}
  src/core/health/{health.controller.ts, health.module.ts, index.ts}
  src/core/http/{logger.middleware.ts, index.ts}
  src/shared/{errors/app-error.ts, errors/to-error-message.util.ts, errors/index.ts, truncate-value.util.ts, index.ts}
  src/telemetry/{telemetry.service.ts, telemetry.controller.ts, telemetry.module.ts, redact.ts, index.ts}
  src/agent/
    agent.module.ts
    socket.service.ts             gateway + executeTool + confirmations
    llm.service.ts                Mercury chat() + Jev decide()
    agent.service.ts              run loop, runTool, checkWrite
    decision.ts                   pure: guardDecision, ruleNextStep, fallbackStep
    context.ts                    pure: stepMessages, elideContext, handedElements
    tools.ts                      schemas, WRITE_TOOLS, CONFIRM_TOOLS, planWrite, slimResult
    agents-config/{analyst.config.ts, editor.config.ts}
    types/{agent.types.ts, agent.events.ts, agent.errors.ts}
frontend/
  package.json, vite.config.ts, vitest.config.ts, tsconfig*.json, eslint.config.js, index.html, .env, .env.example, CLAUDE.md
  src/main.tsx, App.tsx, index.css
  src/api/{BASE_URL.ts, queryClient.ts, health.ts, index.ts}
  src/store/{index.ts, hooks.ts}
  src/components/{ErrorBoundary.tsx, icons.tsx}
  src/utils/idb.ts
  src/features/settings/{store/ui.slice.ts, hooks/useApplySettings.ts}
  src/features/topbar/components/TopAppBar.tsx
  src/features/whiteboard/
    components/WhiteboardEditor.tsx
    lib/{board-api.ts, board-store.ts}
    mock/demo-board.ts
    store/board.slice.ts
    tools/utils/{scene-index.ts, normalize-text.ts, bounds.ts, palette.ts, elk-layout.ts, index.ts}
    tools/board-tools/{discovery,searching,connections,selection,diagram,editing}/*.tools.ts + index.ts
    tools/board-tools/index.ts    registry: name → handler
    tools/types.ts
  src/features/agent/
    agent.types.ts
    store/agent.slice.ts
    lib/{socket.ts, engine.ts, persist.ts, selection.ts, tool-labels.ts, tool-views.ts, undo-log.ts,
         board-position.ts, ledger-width.ts, suggestions.ts, time.ts, use-elapsed.ts, answer-text.ts}
    components/{AgentShell, RunLedger, AgentOverlay, Composer, ConfirmationCard, LedgerResizer, Markdown, icons}.tsx
    agent.css, index.ts
```

---

### Task 1: Backend scaffold (config, health, shared, CORS)

**Files:** Create everything under `backend/` except `src/telemetry` and `src/agent`; plus repo-root `.gitignore` (`node_modules`, `dist`, `.env`, `backend/telemetry/`).
**Port from:** `spreadsheet-editor/backend/{package.json, tsconfig*.json, nest-cli.json, eslint.config.mjs, .prettierrc, src/config, src/core, src/shared, src/main.ts}`.

**Interfaces — Produces:**
- `AppConfigService` getters: `port: number`, `inceptionApiKey: string | undefined`, `inceptionModel: string`, `inceptionMaxTokens: number`, `openRouterApiKey: string | undefined`, `jevModel: string`, `telemetryEnabled: boolean`, `corsOrigins: string[]` (default `['http://localhost:5174']`, env `CORS_ORIGINS` comma list).
- `parseEnv(raw: Record<string, string | undefined>): Env` in `env.schema.ts`.
- `AppError(code: string, message: string)`, `toErrorMessage(err: unknown): string`, `truncateValue(s: string, max: number): string`.

- [ ] **Step 1:** `npm init` via copying the spreadsheet `package.json` deps list (drop `@langchain/*`, `class-*` unless used), name `whiteboard-agent-server`; `npm install`.
- [ ] **Step 2: Failing test** `src/config/env.schema.spec.ts`:
  - `parseEnv({})` → `port === 4100`, `inceptionModel === 'mercury-2'`, `inceptionMaxTokens === 4096`, `jevModel === 'typesafe/jev-1.14'`, `telemetryEnabled === true`.
  - `parseEnv({ SERVER_PORT: '5000', PORT: '4100' }).port === 5000`.
  - `parseEnv({ TELEMETRY_ENABLED: 'false' }).telemetryEnabled === false`.
- [ ] **Step 3:** Run `npx jest src/config` → FAIL. Implement schema + service. Run → PASS.
- [ ] **Step 4:** Copy spreadsheet `backend/.env` → `backend/.env`, set `PORT=4100`. Write `.env.example`.
- [ ] **Step 5:** `npm run build` passes; `npm run start:dev` → `curl localhost:4100/health` returns 200. Stop server.
- [ ] **Step 6:** Commit `chore: scaffold whiteboard backend with config, health and shared errors`.

### Task 2: Telemetry module

**Files:** `backend/src/telemetry/*`, test `telemetry.service.spec.ts`, `redact.spec.ts`.
**Port from:** `spreadsheet-editor/backend/src/telemetry/`.

**Interfaces — Produces:**
- `interface BoardShape { boardHash: string; counts: Record<string, number>; frames: number }`
- `interface DecisionRecord { step: number; pick: string | null; ran: string; confidence: number | null; wantsChange: number | null; followUp: number | null; guard: string | null }`
- `interface ToolCallRecord { runId; agent; step; tool; outcome: 'ok'|'failed'|'refused'|'declined'; reason?; error?; errorCode?; durationMs; resultChars; args: unknown; board: BoardShape | null }`
- `redactArgs(tool: string, args: unknown): unknown` — strings → `{ len }`, `label`/`text` fields → length, `nodes` → `{ count }`, `edges` → `{ count }`, id arrays → `{ count }`; numbers/booleans/enum strings in a small allow-list (`direction`, `shape`, `type`, `match`) kept.
- `TelemetryService`: `registerTools(names: string[])`, `recordTool(r: ToolCallRecord)`, `recordRun(r: RunRecord)`, `recordFeedback(runId: string, action: 'undo')`, `toolSummary()`, `runSummary()`. Writes `telemetry/tool-calls.jsonl`, `telemetry/runs.jsonl`; no-op when disabled.

- [ ] **Step 1: Failing tests:**
  - `redactArgs('update_elements', { updates: [{ id: 'el_1', label: 'Secret' }] })` contains no `'Secret'` anywhere in `JSON.stringify`.
  - `redactArgs('create_diagram', { nodes: [{},{}], edges: [{}], direction: 'right' })` → `{ nodes: { count: 2 }, edges: { count: 1 }, direction: 'right' }`.
  - `toolSummary()` after recording 3 `query_elements` (1 failed) and registering `['query_elements','find_text']` → `query_elements.failureRate ≈ 0.333`, `neverCalled` includes `'find_text'` (use a temp dir via constructor option `dir`).
- [ ] **Step 2:** Run → FAIL; implement; run → PASS.
- [ ] **Step 3:** Commit `feat: add tool and run telemetry module`.

### Task 3: Agent types, events, LLM service

**Files:** `backend/src/agent/types/*`, `llm.service.ts`, test `llm.service.spec.ts`.
**Port from:** `spreadsheet-editor/backend/src/agent/{types/*, llm.service.ts}` — same endpoints, request bodies, max-token cap, abort handling.

**Interfaces — Produces:**
- Types from the spreadsheet `agent.types.ts` with these renames: `cellsChanged → elementsChanged`; `FoundRows → FoundElements { where: unknown; ids: string[]; labels: string[]; total: number }`; `LoopState.foundRows → foundElements`; `StepRecord.foundRows → foundElements`; `RunSelection = { id: string; label?: string }`; `RunTelemetry.sheet → board: BoardShape | null`; `ConfirmationAnswer { accepted: boolean; items?: number[] }`.
- `AGENT_WS_EVENTS` — identical names to spec §6.
- `LlmService.chat(messages: ChatMessage[], opts: { tools?: ToolDefinition[]; signal?: AbortSignal }): Promise<LlmResponse>` (throws `AppError('LLM_NOT_CONFIGURED')` without key).
- `LlmService.decide<T extends string>(state: object, q: { instructions: string; criteria: Record<T,string>; flags?: Record<string,string> }, signal?): Promise<Decision<T> | null>` — `null` when no key or on any error.

- [ ] **Step 1: Failing tests** (mock `global.fetch`):
  - `chat` with no key rejects with code `LLM_NOT_CONFIGURED`.
  - `chat` maps an OpenAI-style response with one `tool_calls` entry to `{ toolCalls: [{ id, function: { name, arguments } }], totalTokens }`.
  - `decide` returns `null` when `fetch` rejects; returns `{ choice:'edit', confidence:0.8, flags:{ wants_change:0.9 } }` from a canned System One response (copy the response shape the spreadsheet `llm.service.ts` parses).
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add agent types, wire events and llm service`.

### Task 4: Tool schemas, planWrite, slimResult

**Files:** `backend/src/agent/tools.ts`, test `tools.spec.ts`.
**Port from:** `spreadsheet-editor/backend/src/agent/tools.ts` (structure only).

**Interfaces — Produces:**
- `ToolDefinition` constants: `DESCRIBE_BOARD, QUERY_ELEMENTS, FIND_TEXT, GET_CONNECTIONS, READ_ELEMENTS, GET_SELECTION, CREATE_DIAGRAM, CONNECT, UPDATE_ELEMENTS, MOVE_INTO_FRAME, DISCONNECT, DELETE_ELEMENTS` — JSON schemas matching spec §5 args exactly; descriptions say "element ids look like el_1a2b3c4d".
- `WRITE_TOOLS: Set<string>` (the six writes); `CONFIRM_TOOLS: Set<string>` = `update_elements, move_into_frame, disconnect, delete_elements`.
- `NAMED_COLORS: Record<string,string>` — `red #e03131, orange #f08c00, yellow #ffec99, green #2f9e44, teal #0c8599, blue #1971c2, violet #6741d9, pink #c2255c, gray #868e96, black #1e1e1e, white #ffffff, transparent transparent`.
- `planWrite(tool: string, args: unknown): { ok: true; plan: WritePlan } | { ok: false; error: string }`, `WritePlan { browserTool: string; browserArgs: Record<string, unknown>; targetIds: string[]; description: string }`. Colors normalized to hex. `browserTool === tool` for all six.
- `slimResult(tool: string, result: unknown): string` — JSON; drops keys `x,y,width,height,version,versionNonce,seed,updated,points,boundElements,rawId`; appends `"note": "showing N of M"` when `total > shown`.

- [ ] **Step 1: Failing tests** (one `it` each):
  - create_diagram: 41 nodes → error mentions `40`; 81 edges → mentions `80`; duplicate node id `a` → mentions `a`; edge `{from:'a',to:'a'}` → error mentions self; edge to `'zz'` (not a node, not `el_`) → error names `zz`; valid 3-node/2-edge → ok, `targetIds: []`, `description` like `"Draw a diagram (3 shapes, 2 connections)"`.
  - update_elements: `{ updates: [{ id:'el_a' }] }` → error "nothing to change"; `strokeColor:'green'` → plan has `'#2f9e44'`; `backgroundColor:'#12345'` → error; `targetIds: ['el_a']`.
  - delete_elements: `{ ids: [] }` → error; `{ ids:['el_a','el_a'] }` → `targetIds: ['el_a']` (deduped).
  - disconnect / connect: `from === to` → error.
  - move_into_frame: missing `frame` → error.
  - slimResult: strips `x` from nested element objects; adds note for `{ total: 120, elements: [80 items] }`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add board tool schemas, write planning and result slimming`.

### Task 5: Pure decision rules and step context

**Files:** `backend/src/agent/decision.ts`, `context.ts`, tests `decision.spec.ts`, `context.spec.ts`.
**Port from:** `agent.service.ts` `decideNext` / `ruleNextStep` / `stepMessages` / context elision / `describeRows` hand-off in the spreadsheet repo — extracted as pure functions here.

**Interfaces — Produces:**
- `guardDecision(d: Decision<NextStep> | null, steps: StepRecord[]): { step: NextStep; guard: string | null; fallback: boolean }` — implements spec §4 guards; when `d === null` it follows `analyse → edit → answer` by step count (the editor always runs in fallback; its prompt keeps it from changing anything unrequested).
- `ruleNextStep(steps: StepRecord[], followUp: number | null): NextStep | 'ask_jev_analyse_or_answer'` — after editor: declined → `answer` (guard `user_declined`); `followUp ≥ 0.5` → `'ask_jev_analyse_or_answer'`; else `answer` (guard `change_done`).
- `repeatEnds(steps: StepRecord[], next: NextStep): boolean`; `MAX_STEPS = 4`.
- `stepMessages(config: AgentConfig, req: RunRequest, steps: StepRecord[]): ChatMessage[]` — exact phrases: `"(Elements I selected for context: el_x \"Auth\", …)"`, `"Done so far in this request:"`, and for editor `"Elements found on the board:"` with last 5 lookups and `"(more match than shown — look them up before acting)"` when `total > ids.length`.
- `elideContext(messages: ChatMessage[], budget = 120_000, keep = 6): ChatMessage[]`.

- [ ] **Step 1: Failing tests:**
  - `d=null, steps=[]` → `analyse, fallback:true`; `d=null, steps=[analyst]` → `edit`; `d=null, steps=[analyst, editor]` → `answer`.
  - `{choice:'answer', confidence:0.9, flags:{wants_change:0.8}}`, steps `[]` → `analyse` guard `wants_change`; steps `[analyst]` → `edit`.
  - `{choice:'edit', confidence:0.5}` steps `[]` → `analyse` guard `low_confidence`; steps `[analyst]` → `answer`.
  - `ruleNextStep([editor{declined:1}], 0.9)` → `answer`; `([editor], 0.7)` → `'ask_jev_analyse_or_answer'`; `([editor], 0.2)` → `answer`.
  - `repeatEnds([analyst], 'analyse') === true`.
  - `stepMessages(EDITOR, { selections:[{id:'el_1',label:'Auth'}] }, [analyst with foundElements total 12 ids 5])` contains `el_1 "Auth"` and the "more match" warning.
  - `elideContext` with 8 large tool messages keeps last 6 intact, first 2 start with `[elided to save context:`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add pure decision guards and step context builder`.

### Task 6: Socket gateway, agent loop, agent configs

**Files:** `socket.service.ts`, `agent.service.ts`, `agents-config/*.ts`, `agent.module.ts`, wire into `app.module.ts`; test `agent.service.spec.ts`.
**Port from:** spreadsheet `socket.service.ts`, `agent.service.ts` (`run`, `runAgent`, `runTool`, `checkWrite`, `finish`, `emit`, cancel, `activeRunId`), `agents-config/*` (prompts adapted to the board per spec §5 "Agents").

**Interfaces:**
- Consumes: Tasks 2–5.
- Produces: `SocketService.executeTool(sessionId, id, name, args, timeoutMs): Promise<unknown>`, `SocketService.requestConfirmation(sessionId, payload): Promise<ConfirmationAnswer>`, `SocketService.emitToSession(sessionId, event, payload)`. `AgentService.run(req: RunRequest): Promise<void>`, `cancel(runId, sessionId): boolean`, `activeRunId(sessionId): string | null`.
- `checkWrite`: for `CONFIRM_TOOLS`, silent `read_elements { ids: targetIds }` (no task events); unknown ids → task fails with the browser's message; build `items: [{ id, label, before?, after? }]` (`after` from the update fields; delete → no `after`); confirmation answer `items` subset → `browserArgs` filtered to those ids/updates. Silent read error → task fails.
- `foundElements` captured from successful `query_elements`/`find_text` results (`ids`, `labels`, `total`).
- Telemetry `board` shape from a silent `describe_board` at run start (counts only).

- [ ] **Step 1: Failing tests** with jest mocks for `LlmService`, `SocketService`, `TelemetryService`:
  - Run where LLM returns one tool call then text → emits in order `started, route, thinking, task.started, task.completed, result`; exactly one `result`.
  - Two identical tool calls in one loop → second gets `Error:` content mentioning "already", no second `executeTool`.
  - Unknown tool name → model receives an error, `executeTool` not called.
  - Every assistant `tool_calls` entry is followed by a matching `tool` message in the next `chat` call's messages, including when args are invalid JSON.
  - `delete_elements` with confirmation `{ accepted:false }` → task `errorCode: 'CONFIRMATION_REJECTED'`, then run ends with `answer` (no further Jev call).
  - Partial approval `{ accepted:true, items:[0] }` on `delete_elements { ids:['el_a','el_b'] }` → browser receives `ids:['el_a']`.
  - Second `run` for the same session while one is active → `result` with `errorCode: 'RUN_IN_PROGRESS'`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** `npx tsc --noEmit`, `npx eslint "src/**/*.ts"`, `npm run build`, boot `npm run start:dev` once (catches `forwardRef` DI errors), stop.
- [ ] **Step 4:** Commit `feat: add socket gateway, decide-act-observe loop and analyst/editor agents`.

### Task 7: Frontend scaffold with Excalidraw board

**Files:** all `frontend/` config files, `src/main.tsx`, `App.tsx`, `index.css`, `src/api/*`, `src/store/*`, `src/components/*`, `src/utils/idb.ts`, `features/settings/*`, `features/topbar/components/TopAppBar.tsx`, `features/whiteboard/{components/WhiteboardEditor.tsx, lib/board-api.ts, lib/board-store.ts, mock/demo-board.ts, store/board.slice.ts}`; test `board-store.spec.ts`.
**Port from:** spreadsheet `frontend/` config, `index.css` tokens/fonts, `api/`, `store/`, `settings/`, `topbar/` (replace workbook/ribbon with board name, save state, import/export), `utils/idb.ts`.

**Interfaces — Produces:**
- `board-api.ts`: `setBoardApi(api: ExcalidrawImperativeAPI | null)`, `getBoardApi(): ExcalidrawImperativeAPI` (throws `Error('board not ready')`), `onBoardChange(cb): () => void`.
- `board-store.ts`: `loadBoard(): Promise<BoardFile | null>`, `saveBoard(b: BoardFile): Promise<void>` (IndexedDB key `board`), `serializeBoard(elements, appState): BoardFile` (uses `serializeAsJSON`), `parseBoardFile(text: string): BoardFile` (throws on invalid), `BoardFile { elements: ExcalidrawElement[]; appState: { viewBackgroundColor?: string }; name: string }`.
- `board.slice.ts`: `{ name: string; saveState: 'saved'|'saving'|'error' }`, actions `nameSet`, `saveStateSet`.
- `demo-board.ts`: `DEMO_BOARD: ExcalidrawElementSkeleton[]` — frame "Checkout service" (Web App, API Gateway, Auth Service, Orders Service, Payments Service, Orders DB, Payments DB, Cache, arrows between) and frame "Sprint retro" (6 stickies, three columns titled Went well / To improve / Actions).
- `WhiteboardEditor` props `{ onReady?(api) }`: loads saved board or converts `DEMO_BOARD`; debounced 500 ms save; theme from `ui.slice`.

- [ ] **Step 1:** Create the Vite app; `npm i` deps (spreadsheet list minus `@univerjs/*`, `xlsx`; plus `@excalidraw/excalidraw@0.18.1`, `elkjs@0.12.2`; dev `vitest@5.1.2`, `jsdom`). `vite.config.ts` `server.port: 5174`. `.env` with `VITE_BACKEND_BASE_URL=http://localhost:4100`. Import `@excalidraw/excalidraw/index.css`.
- [ ] **Step 2: Failing test** `board-store.spec.ts`: `parseBoardFile(serialize…)` round-trips element ids and name; `parseBoardFile('{"nope":1}')` throws.
- [ ] **Step 3:** FAIL → implement → PASS (`npx vitest run`).
- [ ] **Step 4:** `npm run build` passes; `npm run dev` shows the demo board at `localhost:5174`, dark/light toggle works, reload keeps edits, export then import of `.excalidraw` restores. Stop server.
- [ ] **Step 5:** Commit `feat: scaffold whiteboard frontend with excalidraw board, autosave and import/export`.

### Task 8: Scene index and tool utils

**Files:** `features/whiteboard/tools/{types.ts, utils/*}`, tests `utils/*.spec.ts`.

**Interfaces — Produces:**
- `tools/types.ts`: `ToolContext { elements: readonly ExcalidrawElement[]; selectedIds: string[] }`; `ToolHandler = (args: Record<string, unknown>) => Promise<unknown>`; `WriteResult { elements: ExcalidrawElement[]; changedIds: string[]; createdIds: string[]; summary: Record<string, unknown> }`.
- `toAlias(rawId: string): string` — `'el_' + first 8 hex of a stable hash (FNV-1a) of rawId`.
- `buildSceneIndex(elements): SceneIndex` with `items: BoardItem[]`, `byAlias: Map<string, BoardItem>`, `rawToAlias`, `arrows: ArrowLink[]`, `frames: BoardItem[]`. `BoardItem { alias; rawId; type: 'rectangle'|'ellipse'|'diamond'|'text'|'sticky'|'frame'|'arrow'|'line'|'other'; label: string; frame: string | null (frame name); color: string; raw: ExcalidrawElement }`. Skips `isDeleted`; folds bound text (`containerId`) into the container's `label` and omits it as its own item; `sticky` = `customData.kind === 'sticky'`; arrow label = its bound text.
- `ArrowLink { alias; from: string | null; to: string | null; label: string }` (aliases).
- `resolveElement(index, ref: string): BoardItem` — alias, then exact label (normalized), then unique contains; throws `Error('No element "X". Close: A, B')` or `Error('"API" is ambiguous: el_a (API, frame Checkout service), el_b (API)')`.
- `normalizeText(s)` — lowercase, collapse whitespace, treat `-–—_` as space.
- `sceneBounds(elements)`, `findEmptySpot(elements, size: {w,h}, near?: Bounds): {x,y}` — right of content with 120 px gap; `near` → right of it, shifting down until no overlap; empty scene → `(0,0)`.

- [ ] **Step 1: Failing tests** (fixture scene built with plain objects matching Excalidraw element shape):
  - Deleted element absent from `items`; container with bound text has `label === 'Auth Service'` and the text element isn't an item.
  - `toAlias('abc') === toAlias('abc')`, matches `/^el_[0-9a-f]{8}$/`.
  - `resolveElement` on two "API" boxes throws message containing `ambiguous` and both aliases; `'auth-service'` resolves to "Auth Service".
  - `findEmptySpot([], {w:100,h:100})` → `{x:0,y:0}`; result never intersects any element bounds for a crowded fixture.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add scene index, element aliases and placement utils`.

### Task 9: Read tools + registry

**Files:** `board-tools/{discovery/describe-board.tools.ts, searching/query-elements.tools.ts, searching/find-text.tools.ts, connections/get-connections.tools.ts, discovery/read-elements.tools.ts, selection/get-selection.tools.ts}` + barrels + `board-tools/index.ts`; tests next to each.

**Interfaces — Produces:**
- Each file exports a pure core `describeBoard(ctx: ToolContext, args): DescribeBoardResult` etc., and a handler built by `makeReadHandler(core)` that pulls `ctx` from `getBoardApi()`.
- Result shapes exactly as spec §5 read table; elements as `{ id: alias, type, label, frame, color }`; `query_elements` `{ total, elements, suggestions? }`; `read_elements` per id `{ id, type, label, frame, size:{w,h}, strokeColor, backgroundColor, fillStyle, strokeWidth, boundTo: alias[] }` and `missing: string[]` for unknown ids.
- `BOARD_TOOLS: Record<string, ToolHandler>` in `board-tools/index.ts` and `runBoardTool(name, args): Promise<unknown>` returning `{ error }` instead of throwing.

- [ ] **Step 1: Failing tests:**
  - `describeBoard` on the demo fixture: `counts.frame === 2`, elements include "Auth Service" with frame "Checkout service", arrows not listed but `connections > 0`; 100-rectangle fixture → 80 listed + `more: 20`; empty scene → zero counts and `note`.
  - `queryElements({ text: ['auth','payments'] })` returns both; `{ type:'sticky', inFrame:'Sprint retro' }` → 6; `{ connectedTo:'Orders Service' }` → its neighbours; `{ text:'billing', match:'equals' }` with none → `total:0` and `suggestions` array.
  - `getConnections({ element:'Orders Service' })` lists outgoing to "Orders DB".
  - `readElements({ ids:['el_nope'] })` → `missing:['el_nope']`.
  - `runBoardTool('nope', {})` → `{ error: … }`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add board read tools and tool registry`.

### Task 10: Diagram layout, create_diagram, connect

**Files:** `utils/elk-layout.ts`, `utils/palette.ts`, `board-tools/diagram/{create-diagram.tools.ts, connect.tools.ts}`; tests.

**Interfaces — Produces:**
- `layoutGraph(nodes: {id;label;shape}[], edges: {from;to;label?}[], direction: 'right'|'down'): Promise<{ positions: Record<string,{x;y;w;h}>; size:{w;h} }>` — elkjs `elk.bundled.js`, `algorithm: 'layered'`, `elk.edgeRouting: 'ORTHOGONAL'`, spacing 60/80; node width `max(140, 9*label.length+40)`, height 70 (sticky 120×120).
- `buildDiagramSkeleton(layout, nodes, edges, origin, existing: SceneIndex, frame?: string, runId?: string): ExcalidrawElementSkeleton[]` — pure; shapes with `label:{text}`, sticky = rectangle `#ffec99` + `customData:{kind:'sticky'}`; arrows with `start:{id}`/`end:{id}` (existing endpoints use their `rawId`); all get `customData.agentRunId`; optional frame skeleton with `children`.
- `create_diagram` handler: resolve edge endpoints (node id or existing alias, else throw `Unknown element "X" in edge`), layout, `findEmptySpot`, convert via `convertToExcalidrawElements(skeleton, { regenerateIds: false })`, `updateScene({ elements: [...current, ...new], captureUpdate: CaptureUpdateAction.IMMEDIATELY })`; returns `{ created: [{id, label}], connections, createdIds, changedIds: [] }`.
- `connect` handler: bound arrow between two resolved elements; label optional.

- [ ] **Step 1: Failing tests** (vitest, `environment: 'jsdom'` only for files importing `@excalidraw/excalidraw`):
  - `layoutGraph` 5 nodes/4 edges incl. a cycle → no two position rects overlap.
  - `buildDiagramSkeleton` with an edge to existing alias → arrow `end.id` equals that element's rawId; every skeleton has `customData.agentRunId`.
  - Placement on empty scene starts at `(0,0)`; on the demo scene no new rect intersects existing bounds.
  - Edge to `'ghost'` → throws message containing `ghost`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add elk-based create_diagram and connect tools`.

### Task 11: Edit tools

**Files:** `board-tools/editing/{update-elements, move-into-frame, disconnect, delete-elements}.tools.ts`; tests.

**Interfaces — Produces:** pure cores `(ctx, args) → WriteResult` plus handlers that apply via `updateScene` with `captureUpdate: IMMEDIATELY`.
- `updateElements`: label change edits the bound text element (`text`, `originalText`) or the text element; colors set `strokeColor` / `backgroundColor` (+ `fillStyle:'solid'` when background set from transparent); bump `version` via `newElementWith`-style copy.
- `moveIntoFrame`: frame by alias or new name (created next to the elements' bounds + 40 px padding); sets `frameId`; elements outside frame bounds moved inside keeping relative layout.
- `disconnect`: marks arrows linking the two (either direction) `isDeleted`.
- `deleteElements`: marks targets, their bound text and arrows left with no endpoint `isDeleted`.
- All: ids missing at execution time go to `summary.skipped` instead of throwing; all-missing → throw `Error('None of those elements are on the board any more')`.

- [ ] **Step 1: Failing tests:**
  - Rename "Auth Service" → "Identity": bound text element text changes; `changedIds` includes container alias.
  - `deleteElements(['Cache'])` also deletes its bound text and the arrow Cache→API; an arrow between two surviving elements stays.
  - `deleteElements` with one stale id + one live → live deleted, `skipped:[stale]`.
  - `moveIntoFrame` into new frame "Data" → elements' `frameId` = new frame raw id, and all inside frame bounds.
  - `disconnect('Orders Service','Orders DB')` removes only arrows between those two.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add update, move-into-frame, disconnect and delete board tools`.

### Task 12: Agent engine, slice, socket, persistence, undo

**Files:** `features/agent/{agent.types.ts, store/agent.slice.ts, lib/{socket, engine, persist, undo-log, tool-labels, tool-views, suggestions, time, use-elapsed, answer-text}.ts}`; tests `agent.slice.spec.ts`, `undo-log.spec.ts`, `tool-views.spec.ts`.
**Port from:** spreadsheet `features/agent/{agent.types.ts, store/agent.slice.ts, lib/*}` — rename sheet concepts: `SheetFocus → BoardFocus { kind; ids: string[] (raw ids); label; approved?: string[] }`; `RunSelection → { id; label? }`; `PendingConfirmation.ranges → items: { id; label; before?; after? }[]`, `approved?: number[]`; `cellsChanged → elementsChanged`.

**Interfaces — Produces:**
- Engine exports: `initEngine()`, `startRun(prompt)`, `retrySend()`, `stopRun()`, `newChat()`, `undoRun()`, `confirmationItems()`, `approveConfirmationItem(i)`, `respondToConfirmation(accepted)`, `runBubbleAction(id)`, `focusConfirmationItem(i | null)`.
- `undo-log.ts`: `recordBefore(runId, elements: ExcalidrawElement[])` (first per id wins), `recordCreated(runId, rawIds)`, `buildUndo(runId, current: ExcalidrawElement[]): ExcalidrawElement[]`, `clearUndo(runId)`.
- Engine runs `tool-call` → before writes, `recordBefore` on target raw ids; after, `recordCreated`; translates aliases in `changedElementIds` back to raw ids for focus/flash.
- `tool-labels.ts`: friendly label per tool, e.g. `describe_board: "Looked over the board"`, `query_elements: "Searched elements"`, `create_diagram: "Drew a diagram"`, `delete_elements: "Removed elements"` (all 12).
- `tool-views.ts`: `buildToolView(tool, fullResult): ToolView` — chips of labels (≤ 8 + "+N"), or small table for `read_elements`/`get_connections`.

- [ ] **Step 1: Failing tests:**
  - Slice: `runStarted → taskStarted → taskFinished → runFinished` sequence ends with status `done`, one task `done`; `confirmationRequested` then `confirmationItemApproved(1)` → `approved:[1]`.
  - `buildUndo`: element A recorded before rename, element B created by run, element C edited by user after run → result has A's old label, B `isDeleted:true`, C's user edit intact.
  - `buildToolView('query_elements', { total: 12, elements: [...10] })` → 8 chips + `"+4"`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Commit `feat: add agent engine, run slice, chat persistence and per-run undo`.

### Task 13: Agent UI (shell, sidebar, composer, confirmation)

**Files:** `features/agent/components/{AgentShell, RunLedger, Composer, ConfirmationCard, LedgerResizer, Markdown, icons}.tsx`, `lib/{ledger-width.ts, selection.ts}`, `agent.css`, `index.ts`; wire `App.tsx`.
**Port from:** the same-named spreadsheet components and `agent.css` (visual parity is the requirement: same layout, motion, spacing, states). Replace sheet bits:
- `selection.ts`: `watchSelection(api, onChange: (sel: RunSelection[]) => void): () => void` from `appState.selectedElementIds` via `onChange`, debounced 250 ms; pill text `"3 elements: Auth, DB, …"`.
- `ConfirmationCard`: list `items` with before → after; hover row → `focusConfirmationItem(i)`; per-row approve, "Approve all", "Decline".
- `AGENT_NAMES = { analyst: 'Analyst', editor: 'Editor' }`, `ROUTE_NOTES` adapted to board wording.
- `suggestions.ts`: "Summarize this board", "Which services talk to Payments DB?", "Draw a login flowchart", "Group the databases into a Data frame".

- [ ] **Step 1:** Implement; `npx tsc -b --force` and `npx eslint .` clean; `npx vitest run` still green.
- [ ] **Step 2:** With both servers running: ask "Summarize this board" → sidebar shows question, steps header, timeline rows with friendly labels and chips, markdown answer; New chat clears; sidebar width persists on reload.
- [ ] **Step 3:** Commit `feat: add agent sidebar, composer with selection pills and confirmation card`.

### Task 14: Canvas overlay (highlights, flash, bubble)

**Files:** `features/agent/lib/board-position.ts`, `components/AgentOverlay.tsx`; test `board-position.spec.ts`.
**Port from:** spreadsheet `AgentOverlay.tsx` (bubble behaviour, docking, close/reopen) and `sheet-position.ts` (role only).

**Interfaces — Produces:**
- `sceneToScreen(rect: {x;y;w;h}, view: { scrollX; scrollY; zoom: number; offsetLeft; offsetTop }): PixelRect` = `((x + scrollX) * zoom, (y + scrollY) * zoom)`, size × zoom, relative to the canvas container.
- `elementsRect(elements, rawIds): {x;y;w;h} | null` (union bounds, 12 px padding, ignores missing).
- Overlay subscribes to `onScrollChange` + `onChange` (rAF-throttled) to re-position. Focus kinds → classes: read `subtle`, write `accent`, confirm `warning`, error `danger`. On `elementsChanged` with created ids: flash 1.2 s and `api.scrollToContent(created, { fitToContent: false, animate: true })` when they're off-screen.

- [ ] **Step 1: Failing tests:** `sceneToScreen({x:10,y:20,w:100,h:50}, {scrollX:5,scrollY:-10,zoom:2,offsetLeft:0,offsetTop:0})` → `{left:30,top:20,width:200,height:100}`; `elementsRect` of two boxes = their union + padding; all-missing → `null`.
- [ ] **Step 2:** FAIL → implement → PASS.
- [ ] **Step 3:** Manual: during "Which services talk to Payments DB?" the outline tracks pan/zoom; "Draw a login flowchart" flashes and scrolls to the new diagram; bubble docks above the input when answered.
- [ ] **Step 4:** Commit `feat: add on-canvas agent overlay with element highlights, flash and answer bubble`.

### Task 15: Docs and end-to-end verification

**Files:** `backend/CLAUDE.md`, `frontend/CLAUDE.md`, root `README.md` (how to run both).
**Port from:** the spreadsheet `CLAUDE.md` files' structure (commands, env, architecture, wire contract, common changes, working rules) rewritten for the board.

- [ ] **Step 1:** Write docs.
- [ ] **Step 2:** Gates — backend: `npx tsc --noEmit`, `npx eslint "src/**/*.ts"`, `npm test`, `npm run build`; frontend: `npx tsc -b --force`, `npx eslint .`, `npx vitest run`, `npm run build`. All pass.
- [ ] **Step 3:** Grep guard: `grep -rn "spreadsheet-editor" backend/src frontend/src` → no matches.
- [ ] **Step 4:** E2E in browser, record each outcome: summarize board; "which services talk to Payments DB?"; "draw a login flowchart"; "rename Auth Service to Identity and make it green" (confirm card shows before→after, accept); "connect Cache to API Gateway"; "delete the Cache box" — decline (run ends, nothing changed), then repeat and accept; Undo (Cache returns, user's other edits intact); cancel mid-run; reload mid-run (run reconciles). Check `GET localhost:4100/telemetry/tools` shows calls and no labels.
- [ ] **Step 5:** Commit `docs: add backend and frontend guides and run instructions`.
