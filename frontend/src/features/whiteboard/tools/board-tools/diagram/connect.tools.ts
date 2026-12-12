import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import {
  buildSceneIndex,
  resolveElement,
  toAlias,
  type SceneIndex,
} from "../../utils";
import { arrowGeometry, routePoints } from "../../utils/elk-layout";
import { currentRunId } from "../run-context";
import {
  attachExistingBindings,
  defaultNewId,
  type ExistingBinding,
} from "./diagram-skeleton";

/** The skeleton for one arrow between two elements already on the board, with both ends to attach after conversion. */
export function buildConnect(
  index: SceneIndex,
  args: { from: string; to: string; label?: string },
  opts: { runId?: string; newId?: (name: string) => string } = {},
): {
  skeleton: ExcalidrawElementSkeleton;
  existingBindings: ExistingBinding[];
} {
  const from = resolveElement(index, String(args.from ?? ""));
  const to = resolveElement(index, String(args.to ?? ""));
  if (from.rawId === to.rawId)
    throw new Error("Cannot connect an element to itself.");

  const arrowId = (opts.newId ?? defaultNewId)("arrow");
  const rect = (i: typeof from) => ({
    x: i.raw.x,
    y: i.raw.y,
    w: i.raw.width,
    h: i.raw.height,
  });
  const route = arrowGeometry(routePoints(rect(from), rect(to)));
  return {
    skeleton: {
      type: "arrow",
      id: arrowId,
      ...route,
      ...(args.label ? { label: { text: args.label } } : {}),
      customData: opts.runId ? { agentRunId: opts.runId } : {},
    } as ExcalidrawElementSkeleton,
    existingBindings: [
      { arrowId, side: "start", elementId: from.rawId },
      { arrowId, side: "end", elementId: to.rawId },
    ],
  };
}

export const connectTool: ToolHandler = async (args) => {
  const api = getBoardApi();
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");
  const { skeleton, existingBindings } = buildConnect(
    buildSceneIndex(api.getSceneElements()),
    args as { from: string; to: string; label?: string },
    { runId: currentRunId() },
  );
  const created = convertToExcalidrawElements([skeleton], {
    regenerateIds: false,
  });
  const next = attachExistingBindings(
    created,
    api.getSceneElementsIncludingDeleted(),
    existingBindings,
  );
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });
  return {
    createdIds: [toAlias(String((skeleton as { id: string }).id))],
    changedIds: [],
  };
};
