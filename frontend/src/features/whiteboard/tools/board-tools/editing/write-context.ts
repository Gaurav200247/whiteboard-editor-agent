import { getBoardApi } from "../../../lib/board-api";
import type { ToolContext, ToolHandler, WriteResult } from "../../types";

/** The live board including deleted elements, which a write must carry along so Excalidraw can reconcile. */
export function writeContext(): ToolContext {
  const api = getBoardApi();
  return {
    elements: api.getSceneElementsIncludingDeleted(),
    selectedIds: Object.keys(api.getAppState().selectedElementIds),
  };
}

/** Puts a write's scene on the board (as one undoable step) and returns what the backend reports to the model. */
export async function commit(
  result: WriteResult,
): Promise<Record<string, unknown>> {
  // Loaded on demand so tool registries can be imported without a browser.
  const { CaptureUpdateAction } = await import("@excalidraw/excalidraw");
  getBoardApi().updateScene({
    elements: result.elements,
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return {
    ...result.summary,
    changedIds: result.changedIds,
    createdIds: result.createdIds,
  };
}

export function makeWriteHandler<A>(
  core: (ctx: ToolContext, args: A) => WriteResult,
): ToolHandler {
  return async (args) => commit(core(writeContext(), args as A));
}
