import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import { buildSceneIndex } from "../../utils";
import {
  attachExistingBindings,
  chooseOrigin,
} from "../diagram/diagram-skeleton";
import { currentRunId } from "../run-context";
import { buildFramesSkeleton, type FrameSpec } from "./frames-skeleton";

interface Args {
  frames: FrameSpec[];
  direction?: "row" | "column";
  near?: string;
}

/** Draws a set of titled frames (board columns, lanes) in free space, empty or with starter notes. */
export const createFramesTool: ToolHandler = async (raw) => {
  const args = raw as unknown as Args;
  const api = getBoardApi();
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");
  const direction = args.direction ?? "row";

  const live = api.getSceneElements();
  const probe = buildFramesSkeleton({
    frames: args.frames,
    direction,
    origin: { x: 0, y: 0 },
  });
  const origin = chooseOrigin(live, probe.size, args.near);
  const { skeleton, frameIds } = buildFramesSkeleton({
    frames: args.frames,
    direction,
    origin,
    runId: currentRunId(),
  });

  const created = convertToExcalidrawElements(skeleton, {
    regenerateIds: false,
  });
  const next = attachExistingBindings(
    created,
    api.getSceneElementsIncludingDeleted(),
    [],
  );
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const after = buildSceneIndex(api.getSceneElements());
  return {
    created: args.frames.flatMap((f, i) => {
      const id = after.rawToAlias.get(frameIds[i]);
      return id ? [{ id, label: f.title }] : [];
    }),
    frames: args.frames.length,
    createdIds: [
      ...new Set(created.flatMap((e) => after.rawToAlias.get(e.id) ?? [])),
    ],
    changedIds: [],
  };
};
