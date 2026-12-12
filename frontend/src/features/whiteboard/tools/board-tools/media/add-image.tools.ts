import type { BinaryFileData } from "@excalidraw/excalidraw/types";
import { fetchPicture } from "../../../../../api/images";
import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import { buildSceneIndex, findSpotBelow, resolveNear } from "../../utils";
import {
  attachExistingBindings,
  chooseOrigin,
} from "../diagram/diagram-skeleton";
import { currentRunId } from "../run-context";
import {
  buildPictureSkeleton,
  placementNote,
  type PictureSize,
} from "./picture-skeleton";

interface Args {
  query: string;
  caption?: string;
  near?: string;
  size?: PictureSize;
}

/** Width over height of an image, read by loading it; 1 when it can't be measured. */
function measureAspect(dataUrl: string): Promise<number> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () =>
      resolve(
        img.naturalWidth && img.naturalHeight
          ? img.naturalWidth / img.naturalHeight
          : 1,
      );
    img.onerror = () => resolve(1);
    img.src = dataUrl;
  });
}

/** Finds one picture for a short search and places it on the board, beside an element or in free space. */
export const addImageTool: ToolHandler = async (raw) => {
  const args = raw as unknown as Args;
  const found = await fetchPicture(args.query);
  if (!found.found) throw new Error(`No picture found for "${args.query}".`);

  const api = getBoardApi();
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");
  const live = api.getSceneElements();
  const fileId = `pic-${crypto.randomUUID()}`;
  const aspect = await measureAspect(found.dataUrl);
  const size = args.size ?? "medium";

  const probe = buildPictureSkeleton({
    fileId,
    aspect,
    size,
    origin: { x: 0, y: 0 },
    title: args.query,
    caption: args.caption,
  });
  // Under the element it belongs to when there is one, otherwise in free space.
  const target = args.near
    ? resolveNear(buildSceneIndex(live), args.near)
    : undefined;
  const origin = target
    ? findSpotBelow(live, probe.bounds, {
        x: target.raw.x,
        y: target.raw.y,
        w: target.raw.width,
        h: target.raw.height,
      })
    : chooseOrigin(live, probe.bounds);
  const { skeleton } = buildPictureSkeleton({
    fileId,
    aspect,
    size,
    origin,
    title: args.query,
    caption: args.caption,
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
  // The file has to be on the board before the element that points at it.
  api.addFiles([
    {
      id: fileId,
      dataURL: found.dataUrl,
      mimeType: found.mimeType,
      created: Date.now(),
    },
  ] as unknown as BinaryFileData[]);
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const after = buildSceneIndex(api.getSceneElements());
  const picture = created.find((e) => e.type === "image");
  const alias = picture ? after.rawToAlias.get(picture.id) : undefined;
  return {
    created: alias ? [{ id: alias, label: args.query }] : [],
    placed: placementNote(target?.label),
    createdIds: [
      ...new Set(created.flatMap((e) => after.rawToAlias.get(e.id) ?? [])),
    ],
    changedIds: [],
  };
};
