import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/** What a tool sees of the board when it runs. */
export interface ToolContext {
  elements: readonly ExcalidrawElement[];
  /** Raw ids of the elements the user has selected. */
  selectedIds: string[];
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<unknown>;

/** What a write tool hands back: the new scene and which elements it touched (aliases). */
export interface WriteResult {
  elements: ExcalidrawElement[];
  changedIds: string[];
  createdIds: string[];
  summary: Record<string, unknown>;
}
