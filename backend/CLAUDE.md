# Backend — CLAUDE.md

NestJS app that runs the whiteboard editor's AI agents. A question arrives over WebSocket, a decision model routes it to the analyst, the editor or both, and they answer or change the board by calling tools that **run in the browser**, against the user's live Excalidraw board.

The agent is a single, deliberately simple module in `src/agent/`. It is a standalone project: nothing here imports from any other repository.

---

## Commands

Run from `backend/`.

| Task | Command |
|---|---|
| Dev server (watch) | `npm run start:dev` |
| Build | `npm run build` |
| Type-check | `npx tsc --noEmit -p tsconfig.json` |
| Lint (no auto-fix) | `npx eslint "src/**/*.ts"` |
| Format | `npm run format` |
| Tests | `npm test` (jest, specs next to the code) |

`npm run lint` runs ESLint **with `--fix`**; use the plain `npx eslint` form to only check. Verify with `tsc`, `npm test`, `npm run build`, and boot the server once after DI changes: Nest wiring errors (like a missing `forwardRef`) only surface at startup.

## Environment

See `.env.example`.

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4100` | HTTP + WebSocket port (`SERVER_PORT` overrides it) |
| `CORS_ORIGINS` | `http://localhost:5174` | Comma-separated browser origins allowed over REST |
| `INCEPTION_API_KEY` | none | **Required** for any run; without it a run fails with `LLM_NOT_CONFIGURED` |
| `INCEPTION_MODEL` | `mercury-2` | Chat model for the agents |
| `INCEPTION_MAX_TOKENS` | `4096` | Cap on output tokens per call |
| `OPENROUTER_API_KEY` | none | Jev, the decision model, via OpenRouter. Without it every run falls back to analyse, then edit, then answer |
| `JEV_MODEL` | `typesafe/jev-1.14` | Jev model id |
| `TELEMETRY_ENABLED` | `true` | Writes `telemetry/*.jsonl` |

`process.env` is read only in `src/config/`.

---

## Architecture (`src/agent/`)

| File | Owns |
|---|---|
| `socket.service.ts` | The WebSocket gateway and everything crossing it: session to socket mapping, incoming `agent.run` / `agent.cancel` / `tool-result` / confirmation answers, outgoing events, `executeTool` (send `tool-call`, await `tool-result`) and `requestConfirmation` |
| `llm.service.ts` | Both models over plain `fetch`: `chat()` is Inception Mercury (OpenAI-compatible); `decide()` is Jev through OpenRouter's System One endpoint, returning `{ choice, confidence, flags }` or `null` |
| `agent.service.ts` | `AgentService.run(request)`: the decide, act, observe loop; `runTool` plans, checks and confirms writes |
| `decision.ts` | Pure: `guardDecision`, `ruleNextStep`, `repeatEnds`, `decisionState`, the question and flags put to Jev |
| `context.ts` | Pure: `stepMessages` (per-step prompt), `elideContext` (context budget) |
| `tools.ts` | Tool definitions, `WRITE_TOOLS`, `CONFIRM_TOOLS`, `planWrite` (validates a write), `slimResult` (what the model reads back) |
| `agents-config/` | `analyst.config.ts` (read-only) and `editor.config.ts` (reads and writes) |
| `types/` | `agent.types.ts`, `agent.events.ts` (wire event names), `agent.errors.ts` |

`SocketService` and `AgentService` inject each other with `forwardRef`. An **agent is a config** (`{ name, systemPrompt, tools, maxIterations }`); the loop is shared.

### Decide, act, observe

Before every step Jev answers one typed choice (`analyse | edit | answer`) plus yes/no flags `wants_change` and `follow_up`, from the request, the last 3 chat turns and every step's result so far.

- A requested change must reach the editor: `answer` with `wants_change` at 0.6 or more and no editor run yet becomes `analyse` (nothing ran) or `edit`.
- Never write on a guess: confidence under 0.55 means `analyse` when nothing ran, otherwise `answer`.
- After the editor, rules decide, not Jev: a declined write ends the run (`user_declined`); otherwise it ends (`change_done`) unless `follow_up` is 0.5 or more, in which case Jev picks between `analyse` and `answer`.
- The same agent twice in a row ends the loop; at most 4 steps.
- Jev unreachable or no key: `analyse`, `edit`, `answer` by step count.
- `answer` before any step (small talk): the analyst replies on its own.

`AgentService.run` never throws; every run ends with exactly one `agent.run.result`. Each agent loops up to 8 iterations (a thinking ping, then a Mercury call with that agent's tools; no tool calls means that content is the final answer); out of iterations means one last call without tools. Every `tool_call` gets a matching `tool` message, even on cancel or bad JSON args.

Guards in `runTool`: only tools in the agent's config reach the browser; an identical repeat call is refused; an identical retry of a failed call is refused; a tool that fails twice in a step is switched off; failures come back to the model as `Error: ...` text. Tool results are cut to 4,000 characters; past about 120k characters of context, older results become a stub (the last 6 stay whole).

**The backend keeps no chat memory.** The browser owns the conversation and sends the last 10 question/answer pairs as `history` with each run.

### The tool set

The model sees elements by a short alias (`el_` plus 8 hex digits) and a label, never coordinates and never raw Excalidraw ids. Read tools: `describe_board`, `query_elements`, `find_text`, `get_connections`, `read_elements`, `get_selection`. Write tools: `create_diagram` (nodes with a `kind`, `color` and `icon`; edges with line styles and arrowheads), `create_sequence_diagram`, `connect`, `update_elements`, `move_into_frame`, `disconnect`, `delete_elements`.

**Writes:** creating (`create_diagram`, `connect`) runs directly. Changing or removing what is already on the board (`CONFIRM_TOOLS`) asks first: `planWrite` validates and normalises the arguments, then `checkWrite` reads the targets with a silent `read_elements` (an id no longer on the board fails the call), builds `items` (label, before, after) and sends `confirmation-request`, waiting up to 2 minutes. No answer, a cancel or a decline all mean no. The user may allow only some items; the write then runs on those. A decline ends the run.

### Wire contract

Event names live in `types/agent.events.ts`. Changing a name or payload is a breaking change: update `frontend/src/features/agent/lib/engine.ts` in the same change.

| Direction | Event | Payload |
|---|---|---|
| in | `register-frontend` | `{ sessionId }`, per-tab id, resent on every connect |
| out | `agent.run.active` | `{ runId or null }`, sent after register |
| in | `agent.run` | `{ prompt, selections?: [{ id, label? }] (max 50), history?: [{ prompt, answer }] (max 10) }` |
| in | `agent.cancel` | `{ runId }`, answered by `agent.cancel.ack { runId, cancelled }` |
| in | `agent.feedback` | `{ runId, action: 'undo' }`, recorded as telemetry |
| out | `agent.run.started` | `{ prompt, startedAt, selections }` |
| out | `agent.run.route` | `{ route, agents, confidence, fallback }` before each step |
| out | `agent.run.thinking` | `{ agent, iteration, text }`; empty text is a "deciding" ping |
| out | `agent.run.task.started` | `{ taskId, agent, iteration, tool, args, kind: read or write, targetIds?, description }` |
| out | `agent.run.task.completed` | `{ taskId, success, durationMs, resultSummary?, changedElementIds?, elementsChanged?, error?, errorCode? }` |
| out | `confirmation-request` | `{ id, tool, args, description, items }`, answered by `confirmation-accepted { id, items? }` or `confirmation-rejected { id }` |
| out | `agent.run.result` | `{ status, finalAnswer, metrics, exhausted?, error?, errorCode? }` |
| out | `tool-call` | `{ id, name, args }`; `id` is the `taskId` |
| in | `tool-result` | `{ id, result }`; a failure is `{ error: string }` inside `result` |

Every `agent.run.*` payload also carries `runId`, `seq` and `ts`, and events are addressed to the **session**, so a reconnect keeps receiving them. A write's browser result carries `changedIds` and `createdIds` (aliases).

### Telemetry (`src/telemetry/`)

Appends JSON lines to `telemetry/tool-calls.jsonl` and `telemetry/runs.jsonl` (gitignored). Every tool call (outcome, duration, result size, redacted args, board shape) and every run (status, each decision with its guard, agents, tokens, elements changed). **Never stored:** element labels, text, questions or answers; text becomes its length and lists become counts. `GET /telemetry/tools` and `GET /telemetry/runs` summarise them (no auth: local use).

REST: `GET /health`, `GET /telemetry/tools`, `GET /telemetry/runs`.

---

## Common changes

**Give an agent another tool:** define it in `tools.ts` (the name must match a browser handler in `frontend/src/features/whiteboard/tools/board-tools/`), add it to the agent's config, and give it a friendly label in `frontend/src/features/agent/lib/tool-labels.ts`. Keep the analyst read-only. A tool that changes the board also goes in `WRITE_TOOLS` (and `CONFIRM_TOOLS` if it changes what exists), with a case in `planWrite` and in `checkWrite`.

**Add an agent:** a new `AgentConfig`, a choice for it in `NEXT_STEP_QUESTION` and `STEP_AGENT_NAME` (`decision.ts`), and an entry in the frontend's `AGENT_NAMES` (`RunLedger.tsx`).

**Change the model or provider:** `llm.service.ts` only, plus env vars in `src/config/env.schema.ts` and `.env.example`.

**Change a limit:** constants at the top of `agent.service.ts`, `decision.ts` and `context.ts`; `maxIterations` in the config.

Diagram quality lives in the prompt too: `agents-config/diagram-guide.ts` teaches the editor designer rules and gives worked examples (flowchart, architecture with icons, UML class, sequence, state, ER, org chart). Drawn elements are clean by default (no sketchy lines, soft colours, rounded cards).

Prompt wording matters: the editor must call a changing tool directly (the app asks the user), and the analyst must never ask the user to confirm a change. Both were real failures in live runs.

## Working rules

- No `any`; `catch (err: unknown)` with `toErrorMessage` from `src/shared`.
- Comments: none by default; only the why, 1 to 3 lines, no history.
- TDD: a failing test first for logic (`decision`, `context`, `tools`, the loop invariants in `agent.service.spec.ts`).
