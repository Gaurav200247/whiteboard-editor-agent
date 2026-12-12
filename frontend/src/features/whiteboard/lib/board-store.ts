import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { idbGet, idbSet } from "../../../utils/idb";

const BOARD_KEY = "whiteboard-data";

/** What the app keeps of a board: the live elements and the one view setting worth restoring. */
export interface BoardFile {
  elements: ExcalidrawElement[];
  appState: { viewBackgroundColor?: string };
  name: string;
}

/** The standard .excalidraw envelope, plus the board name as a harmless extra key. */
export function serializeBoard(
  elements: readonly ExcalidrawElement[],
  appState: { viewBackgroundColor?: string },
  name: string,
): string {
  return JSON.stringify({
    type: "excalidraw",
    version: 2,
    source: "whiteboard-editor-agent",
    name,
    elements: elements.filter((e) => !e.isDeleted),
    appState: { viewBackgroundColor: appState.viewBackgroundColor },
    files: {},
  });
}

export function parseBoardFile(text: string): BoardFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("This file is not an Excalidraw board.");
  }
  const d = data as { type?: unknown; elements?: unknown; appState?: unknown; name?: unknown } | null;
  if (!d || d.type !== "excalidraw" || !Array.isArray(d.elements)) {
    throw new Error("This file is not an Excalidraw board.");
  }
  const appState = (d.appState ?? {}) as { viewBackgroundColor?: string };
  return {
    elements: (d.elements as ExcalidrawElement[]).filter((e) => !e.isDeleted),
    appState: { viewBackgroundColor: appState.viewBackgroundColor },
    name: typeof d.name === "string" && d.name.trim() ? d.name : "Untitled board",
  };
}

export async function loadBoard(): Promise<BoardFile | null> {
  try {
    const text = await idbGet<string>(BOARD_KEY);
    return text ? parseBoardFile(text) : null;
  } catch {
    return null;
  }
}

export async function saveBoard(
  elements: readonly ExcalidrawElement[],
  appState: { viewBackgroundColor?: string },
  name: string,
): Promise<void> {
  await idbSet(BOARD_KEY, serializeBoard(elements, appState, name));
}
