// Real backend integration: translates the `agent.run.*` socket events into
// the redux actions the UI renders, runs the tools the backend asks for against
// the live board, and exposes the run/stop/new-chat entry points the components call.

import { store } from "../../../store";
import { maybeBoardApi } from "../../whiteboard/lib/board-api";
import { fitToElements } from "../../whiteboard/lib/fit-view";
import { runBoardTool } from "../../whiteboard/tools/board-tools";
import { setCurrentRunId } from "../../whiteboard/tools/board-tools/run-context";
import { buildSceneIndex, resolveElement } from "../../whiteboard/tools/utils";
import { getSocket } from "./socket";
import { isForeignRun, isRejection } from "./run-events";
import { persistAgentState } from "./persist";
import { toolActivity, toolDetail, toolLabel } from "./tool-labels";
import { toolView, type ToolView } from "./tool-views";
import { withoutLeadingTitle } from "./answer-text";
import { buildUndo, clearUndo, diffScenes, hasUndo, recordBefore, recordCreated, snapshotScene } from "./undo-log";
import type { ConfirmItem, RunSelection, Task } from "../agent.types";
import {
  answerSet,
  bubbleActionsSet,
  bubbleBodySet,
  bubbleNowSet,
  bubbleSet,
  chatCleared,
  confirmationCleared,
  confirmationItemApproved,
  confirmationRequested,
  contextCleared,
  draftSet,
  elementsChanged,
  flashRequested,
  focusSet,
  footerSet,
  overlayReopened,
  pendingCleared,
  revealRequested,
  routeSet,
  runFinished,
  runInterrupted,
  runReset,
  runStarted,
  sendFailed,
  sendStarted,
  taskFinished,
  taskStarted,
  think,
} from "../store/agent.slice";

// A plain `const dispatch = store.dispatch` would grab `store` at module-eval
// time, and the import chain can run this module before the store has finished
// assigning its export. Wrapping the call defers the access until something runs.
function dispatch(action: Parameters<typeof store.dispatch>[0]) {
  return store.dispatch(action);
}

// ── Wire payload shapes (local: the frontend shares no types package with the backend) ──

interface StartedPayload {
  runId: string;
  prompt: string;
  selections?: RunSelection[];
}
interface ThinkingPayload {
  runId?: string;
  agent?: string;
  iteration: number;
  text: string;
}
interface RoutePayload {
  runId?: string;
  route: string;
  agents: string[];
  fallback: boolean;
}
interface TaskStartedPayload {
  runId?: string;
  taskId: string;
  agent?: string;
  iteration: number;
  tool: string;
  args: Record<string, unknown>;
  kind: "read" | "write";
  targetIds?: string[];
  description: string;
}
interface TaskCompletedPayload {
  runId?: string;
  taskId: string;
  success: boolean;
  durationMs: number;
  resultSummary?: string;
  error?: string;
  changedElementIds?: string[];
  elementsChanged?: number;
}
interface ResultPayload {
  runId: string;
  status: "completed" | "failed" | "cancelled";
  finalAnswer: string | null;
  exhausted?: boolean;
  errorCode?: string;
  metrics: { iterations: number; llmCalls: number; toolCalls: number; totalTokens: number; durationMs: number; elementsChanged: number };
  error?: string;
}
interface ToolCallPayload {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

const DIAGRAM_TOOLS = new Set(["create_diagram", "create_sequence_diagram", "create_wireframe", "create_frames"]);
const WRITE_TOOLS = new Set(["add_image", "create_wireframe", "create_frames", "create_diagram", "create_sequence_diagram", "connect", "update_elements", "move_into_frame", "disconnect", "delete_elements"]);

// Matches the backend's limits on the history it accepts with a question.
const MAX_SENT_TURNS = 10;
const MAX_SENT_CHARS = 4000;

// ── Board helpers ──

/** Raw Excalidraw ids for element aliases the backend reports, as the board stands now. */
function rawIds(aliases: readonly string[] | undefined): string[] {
  const api = maybeBoardApi();
  if (!api || !aliases?.length) return [];
  const index = buildSceneIndex(api.getSceneElements());
  return aliases.flatMap((a) => index.byAlias.get(a)?.rawId ?? []);
}

let lastChangedIds: string[] = [];
const viewsByTaskId = new Map<string, ToolView>();
// Elements a finished read points at (aliases), so the board can outline them when the task completes.
const resultTargets = new Map<string, string[]>();

const ALIAS = /^el_[0-9a-f]{8}$/;
const MAX_OUTLINED = 30;

/** Element aliases a tool result mentions as `id`, `to` or `from`: what it found or looked at. */
function aliasesIn(value: unknown, into = new Set<string>()): Set<string> {
  if (into.size >= MAX_OUTLINED) return into;
  if (Array.isArray(value)) {
    for (const v of value) aliasesIn(v, into);
  } else if (value && typeof value === "object") {
    for (const [key, v] of Object.entries(value)) {
      if ((key === "id" || key === "to" || key === "from") && typeof v === "string" && ALIAS.test(v)) into.add(v);
      else aliasesIn(v, into);
    }
  }
  return into;
}

/** Raw ids for the elements a call's arguments name, by alias or by label, as the board stands now. */
function argTargets(args: Record<string, unknown>): string[] {
  const api = maybeBoardApi();
  if (!api) return [];
  const refs = [args.element, args.connectedTo, args.near, ...(Array.isArray(args.ids) ? args.ids : []), args.from, args.to].filter(
    (r): r is string => typeof r === "string" && !!r,
  );
  if (!refs.length) return [];
  const index = buildSceneIndex(api.getSceneElements());
  return refs.flatMap((ref) => {
    try {
      return resolveElement(index, ref).rawId;
    } catch {
      return [];
    }
  });
}

function focus(kind: "read" | "write" | "error" | "done", ids: string[], label: string, approved?: string[]) {
  dispatch(focusSet({ kind, ids, label, approved }));
}
const unfocus = () => dispatch(focusSet(null));

/** Whether an event belongs to a run other than the one on screen (see isForeignRun). */
function foreign(p: { runId?: string }): boolean {
  const { runId, status } = store.getState().agent;
  return isForeignRun(runId, status, p.runId);
}

function elapsedLabel(): string {
  const { startedAt } = store.getState().agent;
  return startedAt ? ((Date.now() - startedAt) / 1000).toFixed(1) + "s" : "0.0s";
}

// ── Event handlers ──

function onStarted(p: StartedPayload) {
  lastChangedIds = [];
  const previous = store.getState().agent.runId;
  if (previous) clearUndo(previous);
  dispatch(runReset());
  dispatch(runStarted({ runId: p.runId, prompt: p.prompt, selections: p.selections ?? [] }));
  setCurrentRunId(p.runId);
}

function onThinking(p: ThinkingPayload) {
  if (foreign(p)) return;
  // Empty text is the backend's "deciding" ping: a status, not reasoning worth keeping.
  if (!p.text.trim()) {
    dispatch(bubbleSet({ mode: "thinking", title: "Thinking" }));
    dispatch(bubbleNowSet({ text: "Deciding what to look at next" }));
    return;
  }
  dispatch(think(p.text));
  dispatch(bubbleNowSet({ text: null }));
}

function onTaskStarted(p: TaskStartedPayload) {
  if (foreign(p)) return;
  const task: Task = {
    id: p.taskId,
    agent: p.agent ?? "analyst",
    tool: p.tool,
    args: p.args,
    targetIds: p.targetIds ?? [],
    kind: p.kind,
    state: "running",
    result: null,
    durationMs: null,
    view: null,
  };
  dispatch(taskStarted(task));

  const ids = [...new Set([...rawIds(p.targetIds), ...argTargets(p.args)])];
  if (ids.length) {
    const label = `${toolActivity(p.tool)} · ${ids.length} element${ids.length === 1 ? "" : "s"}`;
    if (p.kind === "write") focus("write", ids, label);
    else {
      focus("read", ids, label);
      dispatch(flashRequested({ ids, kind: "scan" }));
    }
  }
  const detail = toolDetail(p.args);
  dispatch(bubbleNowSet({ text: `${toolActivity(p.tool)}${detail ? ` · ${detail}` : ""}` }));
}

function onTaskCompleted(p: TaskCompletedPayload) {
  if (foreign(p)) return;
  const result = p.success ? (p.resultSummary ?? "done") : (p.error ?? "failed");
  const view = viewsByTaskId.get(p.taskId) ?? null;
  viewsByTaskId.delete(p.taskId);
  dispatch(taskFinished({ id: p.taskId, state: p.success ? "done" : "failed", result, durationMs: p.durationMs, view }));

  const task = store.getState().agent.tasks[p.taskId];
  const label = task ? toolLabel(task.tool) : "Step";
  dispatch(bubbleNowSet({ text: p.success ? label : `${label} · failed`, done: p.success }));

  if (!p.success) {
    resultTargets.delete(p.taskId);
    const failed = rawIds(task?.targetIds);
    if (failed.length) focus("error", failed, p.error ?? "failed");
    return;
  }
  // A read has finished: outline what it found, so the board shows what the answer is about.
  const found = rawIds(resultTargets.get(p.taskId));
  resultTargets.delete(p.taskId);
  if (task?.kind === "read" && found.length) {
    focus("read", found, `${toolLabel(task.tool)} · ${found.length} element${found.length === 1 ? "" : "s"}`);
    dispatch(flashRequested({ ids: found, kind: "scan" }));
  }
  const changed = rawIds(p.changedElementIds);
  if (changed.length) {
    lastChangedIds = [...new Set([...lastChangedIds, ...changed])];
    dispatch(flashRequested({ ids: changed, kind: "write" }));
    dispatch(revealRequested());
    // A new design is shown whole, so nobody has to zoom out or scroll to see it.
    const board = maybeBoardApi();
    if (board && task && DIAGRAM_TOOLS.has(task.tool)) fitToElements(board, changed, { animate: true });
    // A picture is shown with the rest of what this run drew, so it never lands unseen beside a design.
    else if (board && task?.tool === "add_image") fitToElements(board, lastChangedIds, { animate: true });
  }
  if (p.elementsChanged) dispatch(elementsChanged({ ids: p.changedElementIds ?? [], count: p.elementsChanged }));
}

function footerFor(p: ResultPayload): string {
  const m = p.metrics;
  const base = `${m.elementsChanged} element${m.elementsChanged === 1 ? "" : "s"} changed · ${m.iterations} iteration${m.iterations === 1 ? "" : "s"} · ${m.toolCalls} tool call${m.toolCalls === 1 ? "" : "s"}`;
  return p.exhausted ? `Stopped at the iteration limit · ${base}` : base;
}

function onResult(p: ResultPayload) {
  const current = store.getState().agent;
  // A run the backend turned away never started: it must not end the one on screen, and the question needs a Retry.
  if (isRejection(p) && p.runId !== current.runId) {
    if (current.pending?.status === "sending") dispatch(sendFailed(current.pending.id));
    return;
  }
  if (foreign(p)) return;
  setCurrentRunId(undefined);
  // The run is over: a confirmation still showing belongs to nothing now.
  dispatch(confirmationCleared());
  dispatch(bubbleNowSet({ text: null }));

  const elapsed = elapsedLabel();
  const changed = p.metrics.elementsChanged;
  const undoable = changed > 0 && hasUndo(p.runId);
  const undoAction = (label: string) => (undoable ? [{ id: "undo", label, icon: "undo" as const }] : []);

  if (p.status === "completed") {
    if (p.finalAnswer) {
      const answer = withoutLeadingTitle(p.finalAnswer);
      dispatch(answerSet(answer));
      dispatch(bubbleBodySet([answer]));
    }
    if (lastChangedIds.length) focus("done", lastChangedIds, "done");
    else unfocus();
    dispatch(bubbleSet({ mode: "answer", title: `Done in ${elapsed}` }));
    dispatch(bubbleActionsSet(undoAction(`Undo ${changed} change${changed === 1 ? "" : "s"}`)));
    dispatch(footerSet(footerFor(p)));
    dispatch(runFinished({ status: "done", elapsed }));
    return;
  }

  if (p.status === "failed") {
    unfocus();
    dispatch(bubbleSet({ mode: "error", title: "Something went wrong" }));
    dispatch(bubbleBodySet([p.error ?? "The run failed."]));
    dispatch(bubbleActionsSet(undoAction("Undo changes")));
    dispatch(footerSet(`Failed · ${footerFor(p)}`));
    dispatch(runFinished({ status: "failed", elapsed }));
    return;
  }

  unfocus();
  dispatch(bubbleSet({ mode: "answer", title: "Stopped by you" }));
  dispatch(
    bubbleBodySet([
      `Stopped. ${changed} element${changed === 1 ? " was" : "s were"} already changed.` + (changed ? " You can undo them together." : ""),
    ]),
  );
  dispatch(bubbleActionsSet(undoAction(`Undo ${changed} change${changed === 1 ? "" : "s"}`)));
  dispatch(footerSet(footerFor(p)));
  dispatch(runFinished({ status: "stopped", elapsed }));
}

// ── Tool transport: the browser executes tools; the backend only asks ──

// On a page load the board appears a moment after the socket connects, so a tool call can arrive first.
const BOARD_READY_TIMEOUT_MS = 5000;
const BOARD_READY_POLL_MS = 100;

async function waitForBoard(): Promise<void> {
  const deadline = Date.now() + BOARD_READY_TIMEOUT_MS;
  while (!maybeBoardApi()) {
    if (Date.now() > deadline) throw new Error("The board is not ready yet. Try again in a moment.");
    await new Promise((resolve) => setTimeout(resolve, BOARD_READY_POLL_MS));
  }
}

async function handleToolCall(call: ToolCallPayload) {
  const socket = getSocket();
  try {
    await waitForBoard();
    const api = maybeBoardApi();
    const runId = store.getState().agent.runId;
    // Before a write, a copy of the scene: afterwards, the difference says exactly what the run touched, for Undo.
    const before = api && runId && WRITE_TOOLS.has(call.name) ? snapshotScene(api.getSceneElementsIncludingDeleted()) : null;

    const result = await runBoardTool(call.name, call.args);

    if (api && runId && before) {
      const diff = diffScenes(before, api.getSceneElementsIncludingDeleted());
      recordBefore(runId, diff.changed);
      recordCreated(runId, diff.created);
    }
    const failed = typeof (result as { error?: unknown } | null)?.error === "string";
    // Only calls the user sees as a task get a view; the backend's own silent reads have none.
    if (!failed && store.getState().agent.tasks[call.id]) {
      viewsByTaskId.set(call.id, toolView(call.name, result, call.args));
      // The whole-board overview would outline everything, which says nothing.
      if (!WRITE_TOOLS.has(call.name) && call.name !== "describe_board") {
        resultTargets.set(call.id, [...aliasesIn(result)]);
      }
    }
    socket.emit("tool-result", { id: call.id, result });
  } catch (err) {
    socket.emit("tool-result", { id: call.id, result: { error: err instanceof Error ? err.message : String(err) } });
  }
}

// ── Wiring (registered once) ──

let initialized = false;

export function initEngine(): void {
  if (initialized) return;
  initialized = true;
  const socket = getSocket();

  socket.on("agent.run.started", onStarted);
  socket.on("agent.run.route", (p: RoutePayload) => {
    if (foreign(p)) return;
    dispatch(routeSet({ route: p.route, agents: p.agents, fallback: p.fallback }));
  });
  socket.on("agent.run.thinking", onThinking);
  socket.on("agent.run.task.started", onTaskStarted);
  socket.on("agent.run.task.completed", onTaskCompleted);
  socket.on("agent.run.result", onResult);

  // Sent on every (re)connect: which run, if any, the backend is still working on for this tab.
  socket.on("agent.run.active", (p: { runId: string | null }) => {
    const { status, runId } = store.getState().agent;
    if (status === "running" && runId !== p.runId) dispatch(runInterrupted({ elapsed: elapsedLabel() }));
  });

  persistOnChange();

  // A question still waiting for the server when the connection drops will not get through.
  socket.on("disconnect", () => {
    const pending = store.getState().agent.pending;
    if (pending?.status === "sending") dispatch(sendFailed(pending.id));
  });

  socket.on("agent.cancel.ack", (p: { runId: string; cancelled: boolean }) => {
    if (!p.cancelled) console.warn("[agent] cancel had no effect: the run had already finished", p.runId);
  });

  socket.on("tool-call", (call: ToolCallPayload) => {
    void handleToolCall(call);
  });

  socket.on(
    "confirmation-request",
    (p: { id: string; tool: string; args: Record<string, unknown>; description?: string; items?: ConfirmItem[] }) => {
      dispatch(confirmationRequested({ ...p, items: p.items ?? [] }));
      // A change waiting for the user must be seen: reopen the overlay if it was closed.
      dispatch(overlayReopened());
      focusConfirmationItem(null);
      dispatch(bubbleNowSet({ text: `Waiting for your OK${p.description ? ` · ${p.description}` : ""}` }));
    },
  );
}

/** Saves the panel shortly after each change, and once more as the page goes away. */
function persistOnChange() {
  let last = store.getState().agent;
  let timer: ReturnType<typeof setTimeout> | null = null;
  store.subscribe(() => {
    const next = store.getState().agent;
    if (next === last) return;
    last = next;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => persistAgentState(next), 250);
  });
  window.addEventListener("pagehide", () => persistAgentState(store.getState().agent));
}

// ── Public entry points (called from the UI) ──

/** Sends the question with the elements waiting above the input; they move onto the question once it starts. */
export function startRun(prompt: string): void {
  const trimmed = prompt.trim();
  if (!trimmed) return;
  const selections = store.getState().agent.contextElements;
  dispatch(contextCleared());
  sendQuestion(trimmed, selections);
}

/** Sends the failed question again, with the elements it had. */
export function retrySend(): void {
  const pending = store.getState().agent.pending;
  if (!pending || pending.status !== "failed") return;
  sendQuestion(pending.prompt, pending.selections);
}

/** Drops a question that could not be sent and puts its text back in the input to edit. */
export function editFailedSend(): void {
  const pending = store.getState().agent.pending;
  if (!pending) return;
  dispatch(draftSet(pending.prompt));
  dispatch(pendingCleared());
}

// No run starting within this long means the question did not get through.
const SEND_TIMEOUT_MS = 5000;

/**
 * Shows the question at once, then waits for the server to start its run.
 * A disconnected socket fails straight away rather than queueing: socket.io
 * would send it on reconnect, and a Retry on top would run it twice.
 */
function sendQuestion(prompt: string, selections: RunSelection[]): void {
  const socket = getSocket();
  const id = crypto.randomUUID();
  dispatch(sendStarted({ id, prompt, selections, sentAt: Date.now() }));

  if (!socket.connected) {
    dispatch(sendFailed(id));
    return;
  }
  socket.emit("agent.run", { prompt, selections, history: recentTurns(), images: store.getState().ui.imagesEnabled });
  setTimeout(() => {
    const pending = store.getState().agent.pending;
    if (pending?.id === id && pending.status === "sending") dispatch(sendFailed(id));
  }, SEND_TIMEOUT_MS);
}

export function stopRun(): void {
  const { runId } = store.getState().agent;
  if (!runId) return;
  getSocket().emit("agent.cancel", { runId });
}

export function resetToIdle(): void {
  dispatch(runReset());
}

/** Starts over: clears the whole conversation. The model forgets it too, since its memory is whatever we send. */
export function newChat(): void {
  dispatch(chatCleared());
}

/** The model's memory for the next question: the last answered turns, including the one on screen. */
function recentTurns(): Array<{ prompt: string; answer: string }> {
  const { agent } = store.getState();
  const turns = [...agent.history, { prompt: agent.prompt, answer: agent.answer }];
  return turns
    .filter((t): t is { prompt: string; answer: string } => !!t.prompt && !!t.answer)
    .slice(-MAX_SENT_TURNS)
    .map((t) => ({ prompt: t.prompt.slice(0, MAX_SENT_CHARS), answer: t.answer.slice(0, MAX_SENT_CHARS) }));
}

/** Reverts what the current run changed or created, leaving everything else (including your own later edits) alone. */
export async function undoRun(): Promise<void> {
  const { runId } = store.getState().agent;
  if (!runId) return;
  // An undo is the clearest sign a run got it wrong, so the backend records it.
  getSocket().emit("agent.feedback", { runId, action: "undo" });
  const api = maybeBoardApi();
  if (api && hasUndo(runId)) {
    const { CaptureUpdateAction } = await import("@excalidraw/excalidraw");
    api.updateScene({
      elements: buildUndo(runId, api.getSceneElementsIncludingDeleted()),
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
  }
  clearUndo(runId);
  resetToIdle();
}

// ── Confirmations ──

/** Indexes of the items still waiting for a decision. */
export function pendingItems(): number[] {
  const { confirmation } = store.getState().agent;
  if (!confirmation) return [];
  const approved = confirmation.approved ?? [];
  return confirmation.items.map((_, i) => i).filter((i) => !approved.includes(i));
}

/**
 * Outlines one item of a waiting change on the board, or all of them when
 * `index` is null. Items already approved are drawn as approved.
 */
export function focusConfirmationItem(index: number | null): void {
  const { confirmation } = store.getState().agent;
  if (!confirmation) return;
  const target = index === null ? confirmation.items : confirmation.items.slice(index, index + 1);
  const ids = rawIds(target.map((i) => i.id));
  if (!ids.length) return;
  const approved = rawIds((confirmation.approved ?? []).map((i) => confirmation.items[i]?.id).filter((id): id is string => !!id));
  focus("write", ids, confirmation.description ?? "Waiting for your OK", approved);
}

/** Approves one item and moves on to the next pending one; once none is left the whole change is applied. */
export function approveConfirmationItem(index: number): void {
  dispatch(confirmationItemApproved(index));
  const pending = pendingItems();
  if (!pending.length) {
    respondToConfirmation(true);
    return;
  }
  focusConfirmationItem(pending.find((i) => i > index) ?? pending[0]);
}

/**
 * Answers the waiting change. Allow applies every item. Don't change keeps
 * what is still pending, but items approved one by one are still applied.
 */
export function respondToConfirmation(accepted: boolean): void {
  const { confirmation } = store.getState().agent;
  if (!confirmation) return;
  const total = confirmation.items.length;
  const approved = confirmation.approved ?? [];
  const someApproved = !accepted && approved.length > 0;
  getSocket().emit(accepted || someApproved ? "confirmation-accepted" : "confirmation-rejected", {
    id: confirmation.id,
    items: someApproved ? approved : undefined,
  });
  dispatch(confirmationCleared());
  const text = accepted
    ? "Applying the change…"
    : someApproved
      ? `Applying ${approved.length} of ${total} elements…`
      : "Change declined";
  dispatch(bubbleNowSet({ text, done: !accepted && !someApproved }));
}

/** Routes an action id from a bubble/answer button to its effect. */
export function runBubbleAction(id: string): void {
  switch (id) {
    case "undo":
      void undoRun();
      return;
    case "stop":
      stopRun();
      return;
  }
}
