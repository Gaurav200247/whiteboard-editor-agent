import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { loadPersistedAgentState } from "../lib/persist";
import type { ToolView } from "../lib/tool-views";
import type {
  BoardFocus,
  BubbleAction,
  BubbleState,
  HistoryTurn,
  PendingConfirmation,
  PendingSend,
  RunRoute,
  RunSelection,
  RunStatus,
  Task,
} from "../agent.types";

export interface AgentState {
  status: RunStatus;
  runId: string | null;
  prompt: string;
  /** The composer's in-progress text, shared between the floating input and the sidebar's idle input. */
  draft: string;
  /** Elements waiting above the input; they go out with the next question. */
  contextElements: RunSelection[];
  /** The elements attached to the question this run is answering. */
  runContext: RunSelection[];
  route: RunRoute | null;
  startedAt: number | null;
  finishedAt: number | null;
  /** The question just sent, until the server starts its run (or it fails to send). */
  pending: PendingSend | null;
  finishedElapsed: string | null;
  /** The model's own words between tool calls, in order. */
  reason: string[];
  tasks: Record<string, Task>;
  bubble: BubbleState;
  boardFocus: BoardFocus | null;
  /** One-shot highlights: elements to pulse on the board. */
  flashes: Array<{ id: string; ids: string[]; kind: "scan" | "write" }>;
  changes: number;
  changedIds: string[];
  answer: string | null;
  footer: string | null;
  confirmation: PendingConfirmation | null;
  /** The user closed this run's on-board overlay; a new run reopens it. */
  overlayClosed: boolean;
  /** Earlier turns of this chat, oldest first; the current run joins them when the next one starts. */
  history: HistoryTurn[];
  /** Bumped to make the board scroll back to what the agent is working on. */
  revealSeq: number;
}

const MAX_HISTORY_TURNS = 20;

/** The history with the run on screen appended, if there is one worth keeping. */
function archiveCurrent(state: AgentState): HistoryTurn[] {
  if (!state.runId || !state.prompt) return state.history;
  const turn: HistoryTurn = {
    runId: state.runId,
    prompt: state.prompt,
    runContext: state.runContext,
    route: state.route,
    reason: state.reason,
    tasks: Object.values(state.tasks),
    answer: state.answer,
    status: state.status,
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    finishedElapsed: state.finishedElapsed,
  };
  return [...state.history.filter((t) => t.runId !== turn.runId), turn].slice(-MAX_HISTORY_TURNS);
}

const EMPTY_BUBBLE: BubbleState = {
  mode: "thinking",
  title: "",
  lines: [],
  now: null,
  nowDone: false,
  actions: [],
};

function idleState(prev?: AgentState): AgentState {
  return {
    status: "idle",
    runId: null,
    prompt: "",
    draft: prev?.draft ?? "",
    contextElements: prev?.contextElements ?? [],
    runContext: [],
    route: null,
    startedAt: null,
    finishedAt: null,
    pending: prev?.pending ?? null,
    finishedElapsed: null,
    reason: [],
    tasks: {},
    bubble: { ...EMPTY_BUBBLE },
    boardFocus: null,
    flashes: [],
    changes: 0,
    changedIds: [],
    answer: null,
    footer: null,
    confirmation: null,
    overlayClosed: false,
    revealSeq: prev?.revealSeq ?? 0,
    history: prev?.history ?? [],
  };
}

const agentSlice = createSlice({
  name: "agent",
  initialState: { ...idleState(), ...loadPersistedAgentState() },
  reducers: {
    /** Clears the panel for the next run; the run on screen moves into the history first. */
    runReset(state) {
      return { ...idleState(state), history: archiveCurrent(state) };
    },
    /** New chat: forget every turn, not just the current one. */
    chatCleared(state) {
      return { ...idleState(state), history: [] };
    },
    runStarted(state, action: PayloadAction<{ runId: string; prompt: string; selections: RunSelection[] }>) {
      Object.assign(state, idleState(state));
      state.status = "running";
      state.runId = action.payload.runId;
      state.prompt = action.payload.prompt;
      state.runContext = action.payload.selections;
      state.pending = null;
      state.startedAt = Date.now();
      state.draft = "";
    },
    routeSet(state, action: PayloadAction<RunRoute>) {
      state.route = action.payload;
    },
    draftSet(state, action: PayloadAction<string>) {
      state.draft = action.payload;
    },
    /** The elements to attach to the next question; the board's current selection replaces the previous one. */
    contextSet(state, action: PayloadAction<RunSelection[]>) {
      state.contextElements = action.payload;
    },
    contextCleared(state) {
      state.contextElements = [];
    },
    think(state, action: PayloadAction<string>) {
      state.reason.push(action.payload);
      state.bubble.mode = "thinking";
      state.bubble.title = "Thinking";
      state.bubble.lines = state.reason.slice(-2);
      state.bubble.now = null;
    },
    bubbleSet(state, action: PayloadAction<Partial<Pick<BubbleState, "mode" | "title">>>) {
      Object.assign(state.bubble, action.payload);
    },
    bubbleBodySet(state, action: PayloadAction<string[]>) {
      state.bubble.lines = action.payload;
    },
    bubbleNowSet(state, action: PayloadAction<{ text: string | null; done?: boolean }>) {
      state.bubble.now = action.payload.text;
      state.bubble.nowDone = !!action.payload.done;
    },
    bubbleActionsSet(state, action: PayloadAction<BubbleAction[]>) {
      state.bubble.actions = action.payload;
    },
    focusSet(state, action: PayloadAction<BoardFocus | null>) {
      state.boardFocus = action.payload;
    },
    flashRequested(state, action: PayloadAction<{ ids: string[]; kind: "scan" | "write" }>) {
      state.flashes.push({ id: crypto.randomUUID(), ...action.payload });
      if (state.flashes.length > 60) state.flashes.shift();
    },
    elementsChanged(state, action: PayloadAction<{ ids: string[]; count: number }>) {
      state.changes += action.payload.count;
      state.changedIds.push(...action.payload.ids);
    },
    /** Tasks keep arrival order: their ids are non-numeric keys, which objects iterate in insertion order. */
    taskStarted(state, action: PayloadAction<Task>) {
      state.tasks[action.payload.id] = action.payload;
    },
    taskFinished(
      state,
      action: PayloadAction<{ id: string; state: "done" | "failed"; result: string; durationMs: number; view: ToolView | null }>,
    ) {
      const t = state.tasks[action.payload.id];
      if (!t) return;
      t.state = action.payload.state;
      t.result = action.payload.result;
      t.durationMs = action.payload.durationMs;
      t.view = action.payload.view;
    },
    answerSet(state, action: PayloadAction<string>) {
      state.answer = action.payload;
    },
    footerSet(state, action: PayloadAction<string | null>) {
      state.footer = action.payload;
    },
    confirmationRequested(state, action: PayloadAction<PendingConfirmation>) {
      state.confirmation = action.payload;
    },
    confirmationCleared(state) {
      state.confirmation = null;
    },
    /** Approves one element of a change to several; it is applied with the others once the user is done. */
    confirmationItemApproved(state, action: PayloadAction<number>) {
      if (!state.confirmation) return;
      const approved = state.confirmation.approved ?? [];
      if (!approved.includes(action.payload)) state.confirmation.approved = [...approved, action.payload];
    },
    overlayClosed(state) {
      state.overlayClosed = true;
    },
    overlayReopened(state) {
      state.overlayClosed = false;
      state.revealSeq += 1;
    },
    revealRequested(state) {
      state.revealSeq += 1;
    },
    /** The page reloaded mid-run and the backend no longer has that run, so its result was never received. */
    runInterrupted(state, action: PayloadAction<{ elapsed: string }>) {
      state.status = "stopped";
      state.finishedElapsed = action.payload.elapsed;
      state.finishedAt = Date.now();
      for (const t of Object.values(state.tasks)) {
        if (t.state === "running") {
          t.state = "failed";
          t.result = "Interrupted by a page reload";
        }
      }
      state.bubble = {
        ...EMPTY_BUBBLE,
        mode: "error",
        title: "Interrupted",
        lines: ["The page reloaded before this run finished. Ask again to get an answer."],
      };
      state.footer = "Interrupted by a page reload";
    },
    runFinished(state, action: PayloadAction<{ status: "done" | "failed" | "stopped"; elapsed: string }>) {
      state.status = action.payload.status;
      state.finishedElapsed = action.payload.elapsed;
      state.finishedAt = Date.now();
    },
    sendStarted(state, action: PayloadAction<Omit<PendingSend, "status">>) {
      state.pending = { ...action.payload, status: "sending" };
    },
    sendFailed(state, action: PayloadAction<string>) {
      if (state.pending?.id === action.payload) state.pending.status = "failed";
    },
    pendingCleared(state) {
      state.pending = null;
    },
  },
});

export const {
  runReset,
  chatCleared,
  runStarted,
  draftSet,
  routeSet,
  contextSet,
  contextCleared,
  think,
  bubbleSet,
  bubbleBodySet,
  bubbleNowSet,
  bubbleActionsSet,
  focusSet,
  flashRequested,
  elementsChanged,
  taskStarted,
  taskFinished,
  answerSet,
  footerSet,
  confirmationRequested,
  confirmationCleared,
  confirmationItemApproved,
  overlayClosed,
  overlayReopened,
  revealRequested,
  runFinished,
  sendStarted,
  sendFailed,
  pendingCleared,
  runInterrupted,
} = agentSlice.actions;

export default agentSlice.reducer;
