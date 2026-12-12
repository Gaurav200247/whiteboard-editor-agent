import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import { buildSceneIndex } from "../../utils";
import { nodeStyle } from "../../utils/diagram-style";
import { layoutGraph } from "../../utils/elk-layout";
import { currentRunId } from "../run-context";
import {
  attachExistingBindings,
  buildDiagramSkeleton,
  chooseOrigin,
  FRAME_PADDING,
  type DiagramEdge,
  type DiagramNode,
} from "./diagram-skeleton";

interface Args {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  direction?: "right" | "down";
  frame?: string;
  near?: string;
}

/** Draws a diagram in free space: ELK places the nodes, Excalidraw binds the arrows. */
export const createDiagramTool: ToolHandler = async (raw) => {
  const args = raw as unknown as Args;
  const api = getBoardApi();
  // Loaded on demand: the converter needs a browser, and tests import the tool registry without one.
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");

  const live = api.getSceneElements();
  // Each node's shape (from its kind) decides how much room it needs, so styles are resolved first.
  const layoutNodes = args.nodes.map((n) => ({
    id: n.id,
    label: n.label,
    shape: nodeStyle(n).shape,
    icon: !!n.icon,
  }));
  const layout = await layoutGraph(
    layoutNodes,
    args.edges,
    args.direction ?? "right",
  );
  const origin = chooseOrigin(
    live,
    layout.size,
    args.near,
    args.frame ? FRAME_PADDING : undefined,
  );
  const { skeleton, existingBindings, shapeIds, files } = buildDiagramSkeleton({
    layout,
    nodes: args.nodes,
    edges: args.edges,
    origin,
    existing: buildSceneIndex(live),
    frame: args.frame,
    runId: currentRunId(),
  });

  const created = convertToExcalidrawElements(skeleton, {
    regenerateIds: false,
  });
  const next = attachExistingBindings(
    created,
    api.getSceneElementsIncludingDeleted(),
    existingBindings,
  );
  // The icons' image files have to be on the board before the elements that point at them.
  if (files.length) api.addFiles(files as unknown as BinaryFileData[]);
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const after = buildSceneIndex(api.getSceneElements());
  const alias = (rawId: string) => after.rawToAlias.get(rawId);
  return {
    created: args.nodes.flatMap((n) => {
      const id = alias(shapeIds[n.id]);
      return id ? [{ id, label: n.label }] : [];
    }),
    connections: args.edges.length,
    createdIds: [...new Set(created.flatMap((e) => alias(e.id) ?? []))],
    changedIds: [],
  };
};
