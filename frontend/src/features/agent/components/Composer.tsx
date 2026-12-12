import { useEffect, useRef, useState } from "react";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import { startRun, stopRun } from "../lib/engine";
import { draftSet, overlayClosed, overlayReopened, revealRequested } from "../store/agent.slice";
import { SUGGESTIONS } from "../lib/suggestions";
import { AgentIcon, StopIcon, UpIcon, XIcon } from "./icons";

/**
 * The floating input over the board. Idle, it's a drawer that opens from the
 * launcher. During and after a run it's part of the run's overlay: its close
 * button hides the whole overlay, and the launcher brings it back with the
 * last answer.
 */
export function Composer() {
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.agent.status);
  const draft = useAppSelector((s) => s.agent.draft);
  const overlayIsClosed = useAppSelector((s) => s.agent.overlayClosed);
  const awaitingConfirmation = useAppSelector((s) => s.agent.confirmation !== null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const idle = status === "idle";
  const running = status === "running";
  const inputRef = useRef<HTMLInputElement>(null);
  // Focus only when the user opened the input themselves, not when a run starting reveals it.
  const focusOnShowRef = useRef(false);

  // A run starting is the drawer's cue to collapse back to the launcher, so
  // the next idle moment always starts closed instead of mid-conversation.
  // Reset during render (React's documented pattern for state that tracks a
  // prop transition) rather than in an effect, which would cost an extra render.
  const [wasIdle, setWasIdle] = useState(idle);
  if (idle !== wasIdle) {
    setWasIdle(idle);
    if (!idle) setDrawerOpen(false);
  }

  const showLauncher = idle ? !drawerOpen : overlayIsClosed;

  const reopen = () => {
    focusOnShowRef.current = true;
    if (idle) setDrawerOpen(true);
    else dispatch(overlayReopened());
  };
  const close = () => {
    if (idle) setDrawerOpen(false);
    else dispatch(overlayClosed());
  };

  useEffect(() => {
    if (showLauncher || !focusOnShowRef.current) return;
    focusOnShowRef.current = false;
    inputRef.current?.focus();
  }, [showLauncher]);

  // Ctrl/Cmd+K opens the input from anywhere; Escape closes the idle drawer.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        if (!showLauncher) return;
        e.preventDefault();
        reopen();
      } else if (e.key === "Escape" && idle && drawerOpen) {
        setDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (running || !draft.trim()) return;
    startRun(draft);
    dispatch(draftSet(""));
    setDrawerOpen(false);
  };

  const runSuggestion = (p: string) => {
    startRun(p);
    setDrawerOpen(false);
  };

  if (showLauncher) {
    // A change is waiting for the user's OK behind a closed overlay: say so, and reopen straight to it.
    if (awaitingConfirmation) {
      return (
        <button type="button" className="cmd-launcher attention" onClick={reopen}>
          <AgentIcon className="i" />
          <span>1 change needs your OK</span>
        </button>
      );
    }
    return (
      <button type="button" className="cmd-launcher" aria-label="Ask the agent (Ctrl K)" onClick={reopen}>
        <AgentIcon className="i" />
      </button>
    );
  }

  return (
    <>
      <div className="cmd-backdrop" onClick={close} />
      {idle && (
        <div className="suggest">
          {SUGGESTIONS.map((sug) => (
            <button key={sug.label} type="button" className="chip" onClick={() => runSuggestion(sug.prompt)}>
              <b>{sug.label}</b>
              {sug.prompt}
            </button>
          ))}
        </div>
      )}
      <form
        className={`command${idle ? " open" : ""}`}
        onSubmit={submit}
        // Clicking the input while a change waits scrolls back to the elements in question.
        onMouseDown={() => awaitingConfirmation && dispatch(revealRequested())}
      >
        <span className="cmd-glyph">
          <AgentIcon className="i" />
        </span>
        <input
          ref={inputRef}
          value={draft}
          onChange={(e) => dispatch(draftSet(e.target.value))}
          aria-label="Ask the agent"
          placeholder="Ask the agent about this board"
        />
        <button type="button" className="cmd-close" aria-label="Close" title="Close" onClick={close}>
          <XIcon className="i" />
        </button>
        {running ? (
          <button type="button" className="cmd-stop" aria-label="Stop run" onClick={stopRun}>
            <StopIcon className="i" />
          </button>
        ) : (
          <button type="submit" className="cmd-send" aria-label="Run" disabled={!draft.trim()}>
            <UpIcon className="i" />
          </button>
        )}
      </form>
    </>
  );
}
