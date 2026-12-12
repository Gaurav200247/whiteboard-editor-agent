import { Fragment, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { contextCleared, draftSet } from "../store/agent.slice";
import type { HistoryTurn, PendingSend, RunRoute, RunSelection, RunStatus, Task } from "../agent.types";
import { editFailedSend, newChat, retrySend, startRun, undoRun } from "../lib/engine";
import { formatMessageTime } from "../lib/time";
import { SUGGESTIONS } from "../lib/suggestions";
import { withoutLeadingTitle } from "../lib/answer-text";
import { toolActivity, toolDetail, toolLabel } from "../lib/tool-labels";
import { toolInputs, type ToolView } from "../lib/tool-views";
import { ConfirmationCard } from "./ConfirmationCard";
import { Markdown } from "./Markdown";
import {
  AgentIcon,
  BoardGridIcon,
  ChevIcon,
  FindIcon,
  FrameIcon,
  LinkIcon,
  ListIcon,
  PaintIcon,
  PlusIcon,
  PointerIcon,
  RightIcon,
  ScanIcon,
  ShapesIcon,
  TrashIcon,
  UnlinkIcon,
  UndoIcon,
  UpIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  XIcon,
} from "./icons";

const TASK_ICON: Record<string, typeof ListIcon> = {
  describe_board: BoardGridIcon,
  query_elements: FindIcon,
  find_text: FindIcon,
  get_connections: LinkIcon,
  read_elements: ScanIcon,
  get_selection: PointerIcon,
  create_diagram: ShapesIcon,
  create_sequence_diagram: ShapesIcon,
  connect: LinkIcon,
  update_elements: PaintIcon,
  move_into_frame: FrameIcon,
  disconnect: UnlinkIcon,
  delete_elements: TrashIcon,
};

const AGENT_NAMES: Record<string, string> = { analyst: "Analyst", editor: "Editor" };
// What the header says the assistant is doing, in plain words, for each step of a run.
const STEP_NOTES: Record<string, string> = {
  analyse: "Looking over the board…",
  edit: "Making the change…",
  answer: "Writing the answer…",
};

// One motion language for the panel: quick ease-out for fades and slides, a soft spring for things that "land".
const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const LAND = { type: "spring", stiffness: 420, damping: 32, mass: 0.8 } as const;

/**
 * The live activity line, always true to the run's state: a change waiting for
 * the user, the tool running right now (with what it's working on), or the step
 * the run is on while the model decides.
 */
function activityText(s: { awaitingConfirmation: boolean; route: RunRoute | null; tasks: Task[] }): string {
  if (s.awaitingConfirmation) return "Waiting for your OK…";
  const running = [...s.tasks].reverse().find((t) => t.state === "running");
  if (running) {
    const detail = toolDetail(running.args);
    return `${toolActivity(running.tool)}${detail ? ` ${detail}` : ""}…`;
  }
  if (s.route?.route === "edit") return "Making the change…";
  if (s.route?.route === "answer") return "Writing the answer…";
  return "Thinking…";
}

function agentName(name: string): string {
  return AGENT_NAMES[name] ?? name.charAt(0).toUpperCase() + name.slice(1);
}

/** One line that always matches what's happening now: idle, the current step, or how the run ended. */
function headerNote(s: {
  status: RunStatus;
  route: RunRoute | null;
  changes: number;
  awaitingConfirmation: boolean;
  tasks: Task[];
}): string {
  if (s.awaitingConfirmation) return "Waiting for your OK on a change";
  const calls = s.tasks.length ? ` · ${s.tasks.length} ${s.tasks.length === 1 ? "tool call" : "tool calls"}` : "";
  const failed = s.tasks.filter((t) => t.state === "failed").length;
  switch (s.status) {
    case "idle":
      return "Ask a question or describe a change";
    case "running":
      return (s.route && STEP_NOTES[s.route.route]) || "Thinking…";
    case "done":
      return s.changes > 0 ? `Done · ${s.changes} ${s.changes === 1 ? "element" : "elements"} changed${calls}` : `Answered${calls}`;
    case "failed":
      return failed ? `Couldn't finish · ${failed} ${failed === 1 ? "step" : "steps"} failed` : "Couldn't finish. The details are below";
    case "stopped":
      return `Stopped${calls}`;
  }
}

function Glyph({ state, title }: { state: string; title?: string }) {
  return (
    <span className="glyph" data-state={state} title={title}>
      {state === "done" && <CheckIcon className="i" />}
      {state === "failed" && <XIcon className="i" />}
    </span>
  );
}

export function RunLedger() {
  const s = useAppSelector((st) => st.agent);
  const scrollRef = useRef<HTMLDivElement>(null);
  const askRef = useRef<HTMLInputElement>(null);
  const tasks = Object.values(s.tasks);
  const note = headerNote({
    status: s.status,
    route: s.route,
    changes: s.changes,
    awaitingConfirmation: s.confirmation !== null,
    tasks,
  });
  // The live activity line: up for the whole run, until the answer takes its place.
  const activity =
    s.status === "running" && !s.answer
      ? activityText({ awaitingConfirmation: s.confirmation !== null, route: s.route, tasks })
      : null;

  // Clicking anywhere in the panel lands in the ask field, unless the click was on a control or ended a text selection.
  const focusAsk = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("button, a, input, textarea, select, label")) return;
    if (window.getSelection()?.toString()) return;
    askRef.current?.focus();
  };

  const contentKey = [
    s.history.length,
    s.pending?.status ?? "",
    s.reason.length,
    Object.keys(s.tasks).length,
    Object.values(s.tasks).filter((t) => t.state !== "running").length,
    s.answer?.length ?? 0,
    s.confirmation?.id ?? "",
  ].join("|");

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || s.status === "idle") return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [contentKey, s.status]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="rail">
        <div className="rail-steps">
          {tasks.map((t) => (
            <Glyph key={t.id} state={t.state} title={toolLabel(t.tool)} />
          ))}
        </div>
      </div>
      <div className="lg-full" onClick={focusAsk}>
        <header className="lg-head">
          <motion.span
            className="lg-mark"
            aria-hidden="true"
            animate={s.status === "running" ? { scale: [1, 1.07, 1] } : { scale: 1 }}
            transition={s.status === "running" ? { duration: 1.8, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
          >
            <AgentIcon className="i" />
          </motion.span>
          <div className="lg-id">
            <span className="lg-title">Board assistant</span>
            <span className="lg-sub" role="status" aria-live="polite" title={s.runId ?? undefined}>
              <span className="lg-dot" aria-hidden="true" />
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={note}
                  className="lg-note"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.18, ease: EASE_OUT }}
                >
                  {note}
                </motion.span>
              </AnimatePresence>
            </span>
          </div>
          <div className="lg-state">
            {(s.status !== "idle" || s.history.length > 0) && (
              <button type="button" className="btn new-chat" onClick={newChat} title="Start a new conversation">
                <PlusIcon className="i" />
                New chat
              </button>
            )}
          </div>
          <AnimatePresence>
            {s.status === "running" && (
              <motion.span
                className="lg-progress"
                aria-hidden="true"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              />
            )}
          </AnimatePresence>
        </header>

        <div className="lg-scroll" ref={scrollRef}>
          {s.status === "idle" && s.history.length === 0 && !s.pending && <EmptyState />}

          {s.history.map((turn) => (
            <Turn key={turn.runId} turn={turn} past />
          ))}

          {s.status !== "idle" && s.prompt && (
            <Turn
              turn={{
                runId: s.runId ?? "current",
                prompt: s.prompt,
                runContext: s.runContext,
                route: s.route,
                reason: s.reason,
                tasks,
                answer: s.answer,
                status: s.status,
                startedAt: s.startedAt,
                finishedAt: s.finishedAt,
                finishedElapsed: s.finishedElapsed,
              }}
              activity={activity}
            />
          )}

          {s.status === "running" && <ConfirmationCard placement="panel" />}

          {s.pending && <PendingQuestion pending={s.pending} />}
        </div>

        {s.changes > 0 && (
          <div className="lg-foot">
            <span>
              <b>{s.changes}</b> {s.changes === 1 ? "element" : "elements"} changed by the agent
            </span>
            <button className="btn" onClick={() => void undoRun()}>
              <UndoIcon className="i" />
              Undo
            </button>
          </div>
        )}

        <AskBar inputRef={askRef} />
      </div>
    </MotionConfig>
  );
}

/**
 * One question and everything shown for it. The run in progress shows all its
 * steps; an earlier turn folds its reasoning and tools behind a toggle so the
 * chat stays readable as it grows.
 */
function Turn({
  turn,
  past = false,
  activity = null,
}: {
  turn: HistoryTurn;
  past?: boolean;
  /** What the live run is doing right now; shown where the answer will appear, until it does. */
  activity?: string | null;
}) {
  // Finished turns appear as they are; only the live one animates in, piece by piece.
  const live = !past;
  // The run in progress starts open so its steps can be followed live; earlier turns start folded.
  const [stepsOpen, setStepsOpen] = useState(!past);
  const showSteps = stepsOpen;
  const hasSteps = turn.reason.length > 0 || turn.tasks.length > 0;

  return (
    <div className={`turn${past ? " past" : ""}`}>
      <section className="sec q" aria-label="Your question">
        {/* The question already animated in as a pending bubble when it was sent. */}
        <QuestionBlock
          prompt={turn.prompt}
          elements={turn.runContext}
          animateIn={false}
          meta={{ at: turn.startedAt, status: "sent" }}
        />
      </section>

      {/* One row heads the whole timeline (reasoning and tool calls) and folds it. */}
      {hasSteps && (
        <button type="button" className="steps-head" onClick={() => setStepsOpen((v) => !v)} aria-expanded={stepsOpen}>
          <ChevIcon className="i" />
          <span className="steps-title">Steps</span>
          <span className="steps-count">{stepsSummary(turn)}</span>
        </button>
      )}

      <AnimatePresence initial={false}>
        {showSteps && (
          <motion.div
            key="steps"
            className="turn-body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT }}
          >
      <section className="sec steps-body">
          <ul className="tasks">
            {turn.reason.map((text, i) => (
              <ThoughtRow key={`thought-${i}`} text={text} animateIn={live} />
            ))}
            {groupRepeats(turn.tasks).map(({ task, count }, i, groups) => (
              <Fragment key={task.id}>
                {(turn.route?.agents.length ?? 0) > 1 && task.agent !== groups[i - 1]?.task.agent && (
                  <li className="task-agent">{agentName(task.agent)}</li>
                )}
                <TaskRow task={task} repeats={count} animateIn={live} />
              </Fragment>
            ))}
          </ul>
      </section>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activity && (
          <motion.div
            key="activity"
            className="activity-row"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.22, ease: EASE_OUT }}
          >
            <span className="activity-mark" aria-hidden="true">
              <AgentIcon className="i" />
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={activity}
                className="activity-text"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16, ease: EASE_OUT }}
              >
                {activity}
              </motion.span>
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {turn.answer && (
        <section className="sec answer" aria-label="Answer">
          <motion.div
            className="answer-card"
            initial={live ? { opacity: 0, y: 10, scale: 0.98 } : false}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={LAND}
          >
            <div className="answer-label">Answer</div>
            <Markdown>{withoutLeadingTitle(turn.answer)}</Markdown>
            {answeredAt(turn) && (
              <span className="msg-meta answer-meta">
                {formatMessageTime(answeredAt(turn) as number)}
              </span>
            )}
          </motion.div>
          <div className="a-foot">
            <CopyButton text={turn.answer} label="Copy answer" />
          </div>
        </section>
      )}
      {past && !turn.answer && turn.status !== "done" && (
        <p className="turn-note">{turn.status === "failed" ? "This run failed." : "This run was stopped before it answered."}</p>
      )}
    </div>
  );
}

/** Copies `text` to the clipboard, flipping to a check for a moment once it lands. */
function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be refused (insecure origin, permissions); there's nothing useful to show for it.
    }
  };

  return (
    <button
      type="button"
      className="q-copy"
      onClick={copy}
      aria-label={copied ? "Copied" : label}
      title={copied ? "Copied" : label}
    >
      {copied ? <CheckIcon className="i" /> : <CopyIcon className="i" />}
    </button>
  );
}

/** When the answer arrived; turns saved before finish times were recorded fall back to send time plus run length. */
function answeredAt(turn: HistoryTurn): number | null {
  if (turn.finishedAt) return turn.finishedAt;
  const seconds = turn.finishedElapsed ? Number.parseFloat(turn.finishedElapsed) : Number.NaN;
  return turn.startedAt && Number.isFinite(seconds) ? turn.startedAt + seconds * 1000 : null;
}

type SendStatus = "sending" | "sent" | "failed";

const SEND_STATUS_LABEL: Record<SendStatus, string> = {
  sending: "Sending",
  sent: "Sent",
  failed: "Not sent",
};

function QuestionBlock({
  prompt,
  elements,
  animateIn,
  meta,
}: {
  prompt: string;
  elements: RunSelection[];
  animateIn: boolean;
  meta: { at: number | null; status: SendStatus };
}) {
  return (
    <>
      <motion.div
        className="q-msg"
        data-send={meta.status}
        initial={animateIn ? { opacity: 0, y: 8, scale: 0.97 } : false}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={LAND}
      >
        <p>{prompt}</p>
        {elements.length > 0 && <ContextPills elements={elements} />}
        <span className="msg-meta" title={SEND_STATUS_LABEL[meta.status]}>
          {meta.at && formatMessageTime(meta.at)}
          {meta.status === "sending" && <ClockIcon className="i" aria-label="Sending" />}
          {meta.status === "sent" && <CheckIcon className="i" aria-label="Sent" />}
          {meta.status === "failed" && <XIcon className="i" aria-label="Not sent" />}
        </span>
      </motion.div>
      <div className="q-foot">
        <CopyButton text={prompt} label="Copy question" />
      </div>
    </>
  );
}

/** The question just sent: shown at once, ticked when the server starts on it, or offered for retry if it didn't get through. */
function PendingQuestion({ pending }: { pending: PendingSend }) {
  return (
    <div className="turn pending">
      <section className="sec q" aria-label="Your question">
        <QuestionBlock
          prompt={pending.prompt}
          elements={pending.selections}
          animateIn
          meta={{ at: pending.sentAt, status: pending.status }}
        />
      </section>
      <AnimatePresence>
        {pending.status === "failed" && (
          <motion.div
            className="send-failed"
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
          >
            <span>Couldn't send. Check your connection.</span>
            <button type="button" className="btn" onClick={editFailedSend}>
              Edit
            </button>
            <button type="button" className="btn primary" onClick={retrySend}>
              Retry
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="lg-empty">
      <div className="lg-intro">
        <h3>Ask about this board, or change it</h3>
        <p>
          The agent reads what is on the board, answers questions about it, draws new diagrams and edits what is there. It
          asks before changing or deleting anything that already exists.
        </p>
      </div>
      <section className="try" aria-label="Suggested questions">
        <div className="sec-h">Try asking</div>
        <ul>
          {SUGGESTIONS.map((sug) => (
            <li key={sug.label}>
              <button type="button" onClick={() => startRun(sug.prompt)}>
                <span>{sug.prompt}</span>
                <RightIcon className="i" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/**
 * Docked at the bottom of the sidebar, in the same slot `.lg-foot` occupies
 * once a run is active — shares `agent.draft` with the bottom composer, so
 * typing here shows up there too (and vice versa), either one being the one
 * true draft.
 */
function AskBar({ inputRef }: { inputRef: React.RefObject<HTMLInputElement | null> }) {
  const dispatch = useAppDispatch();
  const draft = useAppSelector((s) => s.agent.draft);
  const elements = useAppSelector((s) => s.agent.contextElements);
  const running = useAppSelector((s) => s.agent.status === "running");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (running || !draft.trim()) return;
    startRun(draft);
    dispatch(draftSet(""));
  };

  return (
    <div className="lg-compose">
      {elements.length > 0 ? (
        <div className="ctx-bar">
          <ContextPills elements={elements} onRemove={() => dispatch(contextCleared())} />
        </div>
      ) : (
        <p className="lg-hint">Select elements on the board to attach them to your question.</p>
      )}
      <form className="lg-ask" onSubmit={submit}>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => dispatch(draftSet(e.target.value))}
          aria-label="Ask the agent"
          placeholder="Ask the agent about this board"
        />
        <button type="submit" aria-label="Ask" disabled={running || !draft.trim()}>
          <UpIcon className="i" />
        </button>
      </form>
    </div>
  );
}

/** "3 elements: Auth, DB, Cache": the elements attached as context, as one pill that can be cleared while it waits to be sent. */
function ContextPills({ elements, onRemove }: { elements: RunSelection[]; onRemove?: () => void }) {
  const names = elements.map((e) => e.label || "Untitled").filter(Boolean);
  const shown = names.slice(0, 3).join(", ");
  const more = names.length > 3 ? `, +${names.length - 3}` : "";
  const text = `${elements.length} ${elements.length === 1 ? "element" : "elements"}${shown ? `: ${shown}${more}` : ""}`;
  return (
    <ul className="ctx-pills" aria-label="Attached elements">
      <li className="ctx-pill" title={names.join(", ")}>
        <span className="ctx-text">{text}</span>
        {onRemove && (
          <button type="button" aria-label="Remove attached elements" onClick={onRemove}>
            <XIcon className="i" />
          </button>
        )}
      </li>
    </ul>
  );
}

// Durations only matter when a step was slow enough to notice.
const SLOW_STEP_MS = 1000;

/** "8 tool calls · 5 failed": what the timeline holds, at a glance, open or folded. */
function stepsSummary(turn: HistoryTurn): string {
  const failed = turn.tasks.filter((t) => t.state === "failed").length;
  const parts = [
    turn.tasks.length ? `${turn.tasks.length} ${turn.tasks.length === 1 ? "tool call" : "tool calls"}` : "",
    failed ? `${failed} failed` : "",
    !turn.tasks.length && turn.reason.length ? "reasoning" : "",
  ];
  return parts.filter(Boolean).join(" · ");
}

/** A piece of the model's own reasoning, shown as a quiet entry in the same timeline as its tool calls. */
function ThoughtRow({ text, animateIn }: { text: string; animateIn: boolean }) {
  return (
    <motion.li
      className="task thought"
      initial={animateIn ? { opacity: 0, y: 4 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
    >
      <span className="thought-node" aria-hidden="true" />
      <div className="thought-text">
        <Markdown>{text}</Markdown>
      </div>
    </motion.li>
  );
}

/** Back-to-back identical calls (same tool, same inputs) shown as one row with a count; the latest one speaks for them. */
function groupRepeats(tasks: Task[]): Array<{ task: Task; count: number }> {
  const groups: Array<{ task: Task; count: number; key: string }> = [];
  for (const task of tasks) {
    const key = `${task.agent}|${task.tool}|${JSON.stringify(task.args)}`;
    const last = groups.at(-1);
    if (last && last.key === key) {
      last.task = task;
      last.count += 1;
    } else {
      groups.push({ task, count: 1, key });
    }
  }
  return groups;
}

/** The line under a step: what it found, or why it failed. */
function stepOutcome(task: Task): string | null {
  if (task.state === "failed") return task.result ?? "This step failed.";
  if (task.state === "done" && task.view && task.view.summary !== "Done") return task.view.summary;
  return null;
}

function TaskRow({ task, repeats = 1, animateIn = false }: { task: Task; repeats?: number; animateIn?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!task) return null;
  const Icon = TASK_ICON[task.tool] ?? ListIcon;
  // A failure's full message sits in the open detail, so the line under the step steps aside.
  const outcome = open && task.state === "failed" ? null : stepOutcome(task);
  const slow = task.durationMs != null && task.durationMs >= SLOW_STEP_MS;
  return (
    <motion.li
      layout="position"
      className={`task${open ? " open" : ""}`}
      data-state={task.state}
      data-kind={task.kind}
      initial={animateIn ? { opacity: 0, x: -8 } : false}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
    >
      <button className="task-h" onClick={() => setOpen(!open)} aria-expanded={open}>
        {/* Keyed by state, so finishing a step re-mounts the node and it pops. */}
        <motion.span
          key={task.state}
          className="task-node"
          aria-hidden="true"
          initial={animateIn && task.state !== "running" ? { scale: 0.6 } : false}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 520, damping: 20 }}
        >
          <Icon className="i" />
        </motion.span>
        <span className="task-text">
          <span className="task-line">
            <span className="tool">{toolLabel(task.tool)}</span>
            <span className="arg">{toolDetail(task.args)}</span>
            {repeats > 1 && <span className="task-repeat" title={`Called ${repeats} times in a row`}>×{repeats}</span>}
          </span>
          <AnimatePresence initial={false}>
            {outcome && (
              <motion.span
                key="outcome"
                className="task-sub"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                transition={{ duration: 0.25, ease: EASE_OUT }}
              >
                {outcome}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <span className="dur">{slow ? `${((task.durationMs ?? 0) / 1000).toFixed(1)}s` : ""}</span>
        <ChevIcon className="i chev" />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="detail"
            className="task-d-wrap"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT }}
          >
            <TaskDetail task={task} />
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

function TaskDetail({ task }: { task: Task }) {
  const args = toolInputs(task.args).map((r) => [r.label, r.value] as const);
  return (
    <div className="task-d">
      {args.length > 0 && (
        <dl className="tv-args">
          {args.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {task.state === "running" && <p className="tv-sum muted">Working…</p>}
      {task.state === "failed" && (
        <p className="tv-sum err">
          <span className="tv-badge" aria-hidden="true">
            <XIcon className="i" />
          </span>
          <span className="tv-text">{task.result ?? "This step failed."}</span>
        </p>
      )}
      {task.state === "done" && <ToolViewBody view={task.view} />}
    </div>
  );
}

function ToolViewBody({ view }: { view: ToolView | null }) {
  return (
    <>
      <p className="tv-sum ok">
        <span className="tv-badge" aria-hidden="true">
          <CheckIcon className="i" />
        </span>
        <span className="tv-text">{view && view.summary !== "Done" ? view.summary : "Completed"}</span>
      </p>
      {view && <ToolViewDetail view={view} />}
    </>
  );
}

function ToolViewDetail({ view }: { view: ToolView }) {
  return (
    <>
      {view.table && (
        <div className="tv-table">
          <table>
            <thead>
              <tr>
                {view.table.columns.map((c, i) => (
                  <th key={i}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.table.rows.map((row, r) => (
                <tr key={r}>
                  {row.map((v, c) => (
                    <td key={c}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {view.table && view.table.more > 0 && <p className="tv-more">+{view.table.more.toLocaleString()} more</p>}
      {view.chips && (
        <ul className="tv-chips">
          {view.chips.map((c, i) => (
            <li key={i}>{c}</li>
          ))}
        </ul>
      )}
      {view.list && (
        <ul className="tv-list">
          {view.list.map((item, i) => (
            <li key={i}>
              <b>{item.label}</b>
              <span>{item.value}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
