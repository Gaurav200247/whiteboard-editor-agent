import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import { buildSceneIndex } from "../../utils";
import {
  FRAME_PADDING,
  attachExistingBindings,
  chooseOrigin,
} from "../diagram/diagram-skeleton";
import { currentRunId } from "../run-context";
import type { AccentName } from "./wireframe-theme";
import {
  buildWireframeSkeleton,
  type WireframeComponent,
  type WireframeDevice,
} from "./wireframe-skeleton";

interface Args {
  device?: WireframeDevice;
  components: WireframeComponent[];
  accent?: AccentName;
  title?: string;
  near?: string;
}

/** Draws one screen of a UI: a phone, tablet or browser window with its components, in free space. */
export const createWireframeTool: ToolHandler = async (raw) => {
  const args = raw as unknown as Args;
  const api = getBoardApi();
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");
  const device = args.device ?? "phone";

  const live = api.getSceneElements();
  // The size is needed to find room before the final positions are known.
  const probe = buildWireframeSkeleton({
    device,
    components: args.components,
    accent: args.accent,
    origin: { x: 0, y: 0 },
  });
  const origin = chooseOrigin(
    live,
    probe.size,
    args.near,
    args.title ? FRAME_PADDING : undefined,
  );
  const { skeleton, files } = buildWireframeSkeleton({
    device,
    components: args.components,
    accent: args.accent,
    origin,
    title: args.title,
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
  // The icons' image files have to be on the board before the elements that point at them.
  if (files.length) api.addFiles(files as unknown as BinaryFileData[]);
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const after = buildSceneIndex(api.getSceneElements());
  return {
    device,
    components: args.components.length,
    createdIds: [
      ...new Set(created.flatMap((e) => after.rawToAlias.get(e.id) ?? [])),
    ],
    changedIds: [],
  };
};
