import { useEffect, useState } from "react";

export const LEDGER_DEFAULT_WIDTH = 392;
export const MIN_WIDTH = 320;
export const MAX_WIDTH = 640;
// The board always keeps most of the screen, however wide the panel is dragged.
const MAX_SHARE = 0.6;
export const KEY_STEP = 16;
const STORAGE_KEY = "agent-ledger-width";

function maxWidthFor(shell: HTMLElement | null): number {
  const share = shell ? shell.clientWidth * MAX_SHARE : MAX_WIDTH;
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, share));
}

export function clampWidth(width: number, shell: HTMLElement | null): number {
  return Math.round(Math.min(maxWidthFor(shell), Math.max(MIN_WIDTH, width)));
}

function readStoredWidth(): number {
  try {
    const stored = Number(localStorage.getItem(STORAGE_KEY));
    return stored >= MIN_WIDTH && stored <= MAX_WIDTH ? stored : LEDGER_DEFAULT_WIDTH;
  } catch {
    return LEDGER_DEFAULT_WIDTH;
  }
}

export function storeWidth(width: number) {
  try {
    localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Blocked storage only means the width isn't remembered next visit.
  }
}

/** The panel's width, kept within bounds as the window resizes. Drives `--ledger-w` on the shell. */
export function useLedgerWidth(shellRef: React.RefObject<HTMLElement | null>) {
  const [width, setWidth] = useState(readStoredWidth);

  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return;
    const ro = new ResizeObserver(() => setWidth((w) => clampWidth(w, shell)));
    ro.observe(shell);
    return () => ro.disconnect();
  }, [shellRef]);

  return [width, setWidth] as const;
}
