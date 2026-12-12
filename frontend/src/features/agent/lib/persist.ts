// Keeps the chat (every earlier turn plus the run in progress) across reloads
// and browser restarts, in localStorage. The backend has no memory of its own:
// each question sends the recent turns from here, so what the user sees and
// what the model remembers are always the same conversation.

import type { AgentState } from "../store/agent.slice";

const STORAGE_KEY = "whiteboard-agent-run-state";
// Bump when the shape of what is stored changes, so an old blob is dropped rather than misread.
const VERSION = 1;

// Flashes, the board highlight and a pending confirmation belong to the live page, not the saved run.
const PERSISTED_KEYS = [
  "status",
  "runId",
  "prompt",
  "draft",
  "contextElements",
  "runContext",
  "route",
  "startedAt",
  "finishedElapsed",
  "finishedAt",
  "reason",
  "tasks",
  "bubble",
  "changes",
  "changedIds",
  "answer",
  "footer",
  "overlayClosed",
  "history",
] as const satisfies ReadonlyArray<keyof AgentState>;

type PersistedState = Pick<AgentState, (typeof PERSISTED_KEYS)[number]>;

export function loadPersistedAgentState(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as { version?: number; state?: Partial<PersistedState> };
    return parsed.version === VERSION && parsed.state ? parsed.state : {};
  } catch {
    return {};
  }
}

export function persistAgentState(state: AgentState): void {
  const picked = Object.fromEntries(PERSISTED_KEYS.map((key) => [key, state[key]]));
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: VERSION, state: picked }));
  } catch {
    // Full or blocked storage only means this tab will not survive a reload.
  }
}
