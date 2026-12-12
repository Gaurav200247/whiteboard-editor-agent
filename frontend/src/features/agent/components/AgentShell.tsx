import { useEffect, useRef } from "react";
import { useAppDispatch, useAppSelector } from "../../../store/hooks";
import WhiteboardEditor from "../../whiteboard/components/WhiteboardEditor";
import { initEngine } from "../lib/engine";
import { useLedgerWidth } from "../lib/ledger-width";
import { watchSelection } from "../lib/selection";
import { contextSet } from "../store/agent.slice";
import "../agent.css";
import { AgentOverlay } from "./AgentOverlay";
import { Composer } from "./Composer";
import { ConfirmationCard } from "./ConfirmationCard";
import { LedgerResizer } from "./LedgerResizer";
import { RunLedger } from "./RunLedger";

/** The board with the agent around it: the floating input and overlay on the board, the run panel beside it. */
export function AgentShell() {
  const shellRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [ledgerWidth, setLedgerWidth] = useLedgerWidth(shellRef);
  const dispatch = useAppDispatch();
  const status = useAppSelector((s) => s.agent.status);
  const ledgerMode = useAppSelector((s) => s.ui.ledgerMode);

  // Connects once for the tab's lifetime; safe to call again (idempotent).
  useEffect(() => {
    initEngine();
  }, []);
  useEffect(() => watchSelection((selection) => dispatch(contextSet(selection))), [dispatch]);

  return (
    <div
      className="agent-shell"
      ref={shellRef}
      data-run={status}
      data-ledger={ledgerMode}
      style={{ "--ledger-w": `${ledgerWidth}px` } as React.CSSProperties}
    >
      <div className="body">
        <div className="board-wrap" ref={wrapRef}>
          <WhiteboardEditor />
          <AgentOverlay wrapRef={wrapRef} />
          <ConfirmationCard />
          <Composer />
        </div>
        <aside className="ledger" aria-label="Run">
          {ledgerMode === "open" && <LedgerResizer shellRef={shellRef} width={ledgerWidth} onChange={setLedgerWidth} />}
          <RunLedger />
        </aside>
      </div>
    </div>
  );
}
