# Frontend — CLAUDE.md

Vite + React 19 + TypeScript app that renders the whiteboard (Excalidraw) and the agent harness UI. It talks to the backend over one Socket.IO connection. The browser is also where the board **tools actually execute**: the backend says what to run, this app runs it against the live Excalidraw instance and reports the result back.

It is a standalone project: nothing here imports from any other repository.

---

## Commands

Run from `frontend/`.

| Task | Command |
|---|---|
| Dev server (port 5174) | `npm run dev` |
| Build | `npm run build` (runs `tsc -b`, then `vite build`) |
| Type-check | `npx tsc -b --force` |
| Lint | `npx eslint .` |
| Tests | `npm test` (vitest; pure logic, no browser) |

## Environment

See `.env.example`. `VITE_BACKEND_BASE_URL` (read in `src/api/BASE_URL.ts`) points at the backend; it defaults to `http://localhost:4100`, the backend's port.

---

## Architecture

```
src/
  api/                  BASE_URL, react-query client, health check
  store/                configureStore (ui, board, agent)
  features/
    whiteboard/
      components/WhiteboardEditor.tsx   Excalidraw mount, autosave, theme
      lib/board-api.ts                  the live Excalidraw API handle + change events
      lib/board-store.ts                .excalidraw file format and IndexedDB save/load
      lib/scene-signature.ts            "was anything edited?" fingerprint for autosave
      mock/demo-board.ts                first-visit board
      tools/
        types.ts                        ToolContext, WriteResult
        utils/                          scene index (aliases, labels), bounds, elk layout, palette, touch
        board-tools/<domain>/*.tools.ts one pure core + one handler per tool; index.ts is the registry
    agent/
      agent.types.ts, store/agent.slice.ts
      lib/  socket.ts, engine.ts, persist.ts, selection.ts, tool-labels.ts, tool-views.ts,
            undo-log.ts, board-position.ts, ledger-width.ts, suggestions.ts, time.ts
      components/  AgentShell, RunLedger, AgentOverlay, Composer, ConfirmationCard, LedgerResizer, Markdown
    settings/  ui.slice (dark mode, sidebar open) + useApplySettings
    topbar/    board name, save state, import/export, theme, Ask AI toggle
```

### Tools run here

Each tool in `board-tools/` is a **pure core** `(ctx, args) => result` (reads) or `=> WriteResult` (writes, the new scene plus changed and created aliases) with a thin handler that reads from, or commits to, the live board. That keeps the logic testable without a browser. `board-tools/index.ts` maps tool names to handlers; `runBoardTool` never throws (a failure comes back as `{ error }`).

The agent sees elements as an alias (`el_` plus 8 hex, `toAlias` in `utils/scene-index.ts`) and a label; `buildSceneIndex` folds bound text into its container's label, skips deleted elements and links arrows to their endpoints. `resolveElement` accepts an alias or a label and **refuses an ambiguous label** by listing the candidates, so an edit never lands on the wrong box. Writes skip ids that vanished since the agent looked and report them.

Two Excalidraw 0.18 facts the code depends on: `convertToExcalidrawElements` binds arrows only between elements in the same batch (so `create_diagram`/`connect` attach arrows to existing elements afterwards with `attachExistingBindings`), and it does not place arrows (geometry is computed from the boxes, see `routePoints`). There is no "mounted" callback; the first `onChange` is the first moment view changes take effect.

### How diagrams are drawn

`utils/diagram-style.ts` holds the look (palette, node kinds, edge styles, clean strokes); `utils/icons.ts` renders lucide icons to SVG images tinted per node (a node with an icon is a card: image on top, grouped with its box, file stored with `api.addFiles`). `create_diagram` lays nodes out with ELK and uses its routed edges (`utils/elk-layout.ts`: sparse pipelines wrap into rows, dense graphs pick the better orientation); `create_sequence_diagram` uses plain geometry (`board-tools/diagram/sequence-skeleton.ts`). New diagrams are placed clear of existing elements and frames. Icon images are hidden from the agent and travel with their card on delete and move.

### Engine and state

`lib/engine.ts` is the only place that knows the wire event names. It maps `agent.run.*` events onto `agent.slice`, runs `tool-call`s, builds readable result views (`tool-views.ts`), and attaches them to the task when `task.completed` arrives with the same id. Components read run state from `agent.slice`, never from the socket.

Chat history lives here, not on the backend: `startRun` sends the last 10 answered turns as `history`; `persist.ts` keeps the chat in localStorage; "New chat" clears it. `sessionId` is generated once per tab (sessionStorage) and never regenerated per socket connection.

**Undo** reverts only what the run touched. Before each write tool the engine copies the scene; afterwards `diffScenes` gives the earlier state of every changed element and the ids of created ones (`undo-log.ts`). `buildUndo` restores those and deletes the created ones, leaving anything else (including your later edits) alone. It is in memory only: a reload loses it, and the Undo button is not offered then.

**Overlay** (`AgentOverlay.tsx`): outlines around the elements the agent is working on, an Agent flag with what it is doing, flashes on read and write, markers on changed elements, and the answer bubble (beside the work, then docked above the floating input). Positions are computed on every render from Excalidraw's scroll and zoom (`board-position.ts`); the board's change events drive the re-render. Reads outline what the result found; the browser resolves label arguments itself.

### Backend contract

Event names and payloads are defined in `backend/src/agent/types/agent.events.ts` and documented in `backend/CLAUDE.md`. If you change one, change both sides in the same change.

---

## Common changes

**Add a board tool handler:** write a pure core and handler in `board-tools/<domain>/`, register it in `board-tools/index.ts`, add the definition with the same name in the backend's `tools.ts`, a friendly label in `lib/tool-labels.ts`, and a view in `lib/tool-views.ts` if the result deserves one. A write tool also goes in the engine's `WRITE_TOOLS` so undo snapshots around it.

**Add run-lifecycle UI:** handle the event in `engine.ts`, add a reducer case in `agent.slice.ts`, and add the key to `PERSISTED_KEYS` in `persist.ts` if it should survive a reload (bump `VERSION` if a key changes shape).

## Working rules

- No `any`; narrow `unknown` in socket payload handlers before dispatching.
- Comments: none by default; only the why, 1 to 3 lines, no history.
- TDD for logic under `tools/`, the slice, undo and geometry. UI is verified by running it: start both servers and ask the agent (needs `INCEPTION_API_KEY` in `backend/.env`).
- Verify with `npx tsc -b --force`, `npx eslint .`, `npm test` and `npm run build`.
