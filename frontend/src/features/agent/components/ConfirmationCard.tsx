import { useAppSelector } from "../../../store/hooks";
import {
  approveConfirmationItem,
  focusConfirmationItem,
  pendingItems,
  respondToConfirmation,
} from "../lib/engine";
import { toolLabel } from "../lib/tool-labels";
import { CheckIcon, PenIcon } from "./icons";

/**
 * Shown when the editor is about to change or remove something already on
 * the board. Nothing happens until the user answers; the backend treats no
 * answer within two minutes as a decline. Each element is a row: hovering it
 * outlines that element on the board, and it can be allowed on its own. The
 * card shows on the board and in the sidebar; answering either one clears both.
 */
export function ConfirmationCard({ placement = "board" }: { placement?: "board" | "panel" }) {
  const confirmation = useAppSelector((s) => s.agent.confirmation);
  // The board copy is part of the overlay: closed with it, brought back from the launcher, which flags the waiting change.
  const overlayIsClosed = useAppSelector((s) => s.agent.overlayClosed);
  const inPanel = placement === "panel";
  if (!confirmation || (!inPanel && overlayIsClosed)) return null;

  const { items } = confirmation;
  const approved = confirmation.approved ?? [];
  const pending = pendingItems();
  const titleId = `confirm-title-${placement}`;

  return (
    <div
      className={`confirm-card${inPanel ? " in-panel" : ""}`}
      // Only one copy announces itself, so a screen reader hears the question once.
      role={inPanel ? "group" : "alertdialog"}
      aria-live={inPanel ? undefined : "assertive"}
      aria-labelledby={titleId}
    >
      <div className="confirm-h" id={titleId}>
        <PenIcon className="i" width={14} height={14} />
        <span>Allow this change?</span>
      </div>
      <p className="confirm-body">
        <b>{confirmation.description ?? toolLabel(confirmation.tool)}</b>
      </p>
      {items.length > 0 && (
        <ul className="confirm-items" onMouseLeave={() => focusConfirmationItem(null)}>
          {items.map((item, i) => {
            const done = approved.includes(i);
            return (
              <li
                key={`${item.id}-${i}`}
                className="confirm-item"
                data-approved={done}
                onMouseEnter={() => focusConfirmationItem(i)}
              >
                <span className="ci-text">
                  <span className="ci-label">{item.label}</span>
                  {(item.before || item.after) && (
                    <span className="ci-change">
                      {item.before ? `${item.before} → ` : ""}
                      {item.after}
                    </span>
                  )}
                </span>
                {done ? (
                  <CheckIcon className="i" width={14} height={14} aria-label="Approved" />
                ) : (
                  pending.length > 1 && (
                    <button type="button" className="ci-allow" onClick={() => approveConfirmationItem(i)}>
                      Allow
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
      {approved.length > 0 && (
        <p className="confirm-approved">
          {approved.length} of {items.length} approved · applied together when you finish
        </p>
      )}
      <p className="confirm-note">You can still undo the whole run when it finishes.</p>
      <div className="confirm-actions">
        <button type="button" className="btn decline" onClick={() => respondToConfirmation(false)}>
          Don't change
        </button>
        <button type="button" className="btn primary" onClick={() => respondToConfirmation(true)}>
          {pending.length > 1 ? "Allow all" : "Allow"}
        </button>
      </div>
    </div>
  );
}
