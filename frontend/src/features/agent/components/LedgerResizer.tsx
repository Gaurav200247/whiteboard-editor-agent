import { useRef } from "react";
import { clampWidth, KEY_STEP, LEDGER_DEFAULT_WIDTH, MAX_WIDTH, MIN_WIDTH, storeWidth } from "../lib/ledger-width";

/**
 * The drag handle on the panel's left edge. While dragging it writes the
 * width straight onto the shell's CSS variable, so the spreadsheet isn't
 * re-rendered on every pointer move; the final width is committed on release.
 */
export function LedgerResizer({
  shellRef,
  width,
  onChange,
}: {
  shellRef: React.RefObject<HTMLElement | null>;
  width: number;
  onChange: (width: number) => void;
}) {
  const dragRef = useRef<{ live: number } | null>(null);

  const commit = (next: number) => {
    onChange(next);
    storeWidth(next);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const shell = shellRef.current;
    if (!shell || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { live: width };
    shell.dataset.resizing = "";
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const shell = shellRef.current;
    if (!dragRef.current || !shell) return;
    const next = clampWidth(shell.getBoundingClientRect().right - e.clientX, shell);
    dragRef.current.live = next;
    shell.style.setProperty("--ledger-w", `${next}px`);
  };

  const endDrag = () => {
    const shell = shellRef.current;
    if (!dragRef.current) return;
    const { live } = dragRef.current;
    dragRef.current = null;
    if (shell) delete shell.dataset.resizing;
    commit(live);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const shell = shellRef.current;
    const keyed: Record<string, number> = {
      ArrowLeft: width + KEY_STEP,
      ArrowRight: width - KEY_STEP,
      Home: MIN_WIDTH,
      End: MAX_WIDTH,
    };
    if (!(e.key in keyed)) return;
    e.preventDefault();
    commit(clampWidth(keyed[e.key], shell));
  };

  return (
    <div
      className="ledger-handle"
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize agent panel"
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={MAX_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      title="Drag to resize · double-click to reset"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onDoubleClick={() => commit(clampWidth(LEDGER_DEFAULT_WIDTH, shellRef.current))}
      onKeyDown={onKeyDown}
    />
  );
}
