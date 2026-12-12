import type {
  AppState,
  ExcalidrawImperativeAPI,
} from "@excalidraw/excalidraw/types";

let api: ExcalidrawImperativeAPI | null = null;
const listeners = new Set<() => void>();

export function setBoardApi(next: ExcalidrawImperativeAPI | null): void {
  api = next;
  // Dev builds only: a handle for driving the board from a browser console or an end-to-end script.
  if (import.meta.env.DEV) Object.assign(window, { __board: next });
}

/** The live Excalidraw API; throws while the board is still mounting so a tool fails with a readable message. */
export function getBoardApi(): ExcalidrawImperativeAPI {
  if (!api) throw new Error("The board is not ready yet.");
  return api;
}

export function maybeBoardApi(): ExcalidrawImperativeAPI | null {
  return api;
}

/** Called by the editor on every scene or view change; overlays and selection watchers subscribe here. */
export function notifyBoardChange(): void {
  for (const l of listeners) l();
}

export function onBoardChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function currentAppState(): AppState {
  return getBoardApi().getAppState();
}
