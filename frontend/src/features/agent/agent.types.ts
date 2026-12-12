/**
 * Domain types for the agent harness. The backend runs a decide, act, observe
 * loop; `lib/engine.ts` maps the `agent.run.*` socket events onto these shapes,
 * so the components in this feature never need to know the wire contract.
 */

import type { ToolView } from "./lib/tool-views";

export type RunStatus = "idle" | "running" | "done" | "failed" | "stopped";

export type FocusKind = "read" | "write" | "error" | "done";

/** What the agent is working on, drawn on the board as an outline. Ids are Excalidraw element ids. */
export interface BoardFocus {
  kind: FocusKind;
  ids: string[];
  label: string;
  /** Elements of a pending change the user has already approved. */
  approved?: string[];
}

export type BubbleMode = "thinking" | "answer" | "error";

export interface BubbleAction {
  id: string;
  label: string;
  icon?: "undo";
  variant?: "primary" | "default";
}

export interface BubbleState {
  mode: BubbleMode;
  title: string;
  lines: string[];
  now: string | null;
  nowDone: boolean;
  actions: BubbleAction[];
}

export type TaskKind = "read" | "write";
export type TaskState = "running" | "done" | "failed";

export interface Task {
  id: string;
  /** Which agent made the call (analyst, editor). */
  agent: string;
  tool: string;
  args: Record<string, unknown>;
  /** Element aliases the call targets, as the backend reports them. */
  targetIds: string[];
  kind: TaskKind;
  state: TaskState;
  result: string | null;
  durationMs: number | null;
  /** A readable view of the result, built in the browser from the full tool output. */
  view: ToolView | null;
}

/** The step the run is on and every agent that has run so far, in order. */
export interface RunRoute {
  route: string;
  agents: string[];
  /** True when the decision model failed or was unsure, so the safe default ran. */
  fallback: boolean;
}

/** A finished question and everything shown for it, kept so the chat reads as a conversation. */
export interface HistoryTurn {
  runId: string;
  prompt: string;
  runContext: RunSelection[];
  route: RunRoute | null;
  reason: string[];
  tasks: Task[];
  answer: string | null;
  status: RunStatus;
  startedAt: number | null;
  finishedAt: number | null;
  finishedElapsed: string | null;
}

/** A question shown the moment it is sent, until the server confirms it by starting a run. */
export interface PendingSend {
  id: string;
  prompt: string;
  selections: RunSelection[];
  sentAt: number;
  status: "sending" | "failed";
}

/** An element attached as context: `id` is its alias (el_xxxxxxxx), `label` what the user sees. */
export interface RunSelection {
  id: string;
  label?: string;
}

/** One element of a pending change: what it is now and what it would become. */
export interface ConfirmItem {
  id: string;
  label: string;
  before?: string;
  after?: string;
}

/** A change to what is already on the board, waiting on the user before the browser runs it. */
export interface PendingConfirmation {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  description?: string;
  items: ConfirmItem[];
  /** Indexes of the items approved one by one; applied together once the user is done. */
  approved?: number[];
}
