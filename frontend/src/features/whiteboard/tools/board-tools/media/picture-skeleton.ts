import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import { FONT_CLEAN } from "../../utils/diagram-style";

/** The longest side of a picture on the board, in scene units. */
export const PICTURE_SIZES = { small: 96, medium: 160, large: 240 } as const;
export type PictureSize = keyof typeof PICTURE_SIZES;

const CAPTION_GAP = 8;
const CAPTION_HEIGHT = 24;

export interface PictureInput {
  fileId: string;
  /** Width divided by height of the picture as downloaded. */
  aspect: number;
  size: PictureSize;
  origin: { x: number; y: number };
  title: string;
  caption?: string;
  runId?: string;
}

/** Where a picture was put, in words the agent can repeat in its answer. */
export function placementNote(nearLabel?: string): string {
  return nearLabel ? `below ${nearLabel}` : "in free space on the board";
}

/** A picture, with an optional caption under it grouped so the two move and delete together. */
export function buildPictureSkeleton(p: PictureInput): {
  skeleton: ExcalidrawElementSkeleton[];
  bounds: { w: number; h: number };
} {
  const longest = PICTURE_SIZES[p.size];
  const aspect = p.aspect > 0 && Number.isFinite(p.aspect) ? p.aspect : 1;
  const w = aspect >= 1 ? longest : Math.round(longest * aspect);
  const h = aspect >= 1 ? Math.round(longest / aspect) : longest;
  const group = p.caption
    ? {
        groupIds: [
          `picture-${p.fileId}-${Math.round(p.origin.x)}-${Math.round(p.origin.y)}`,
        ],
      }
    : {};
  const skeleton: ExcalidrawElementSkeleton[] = [
    {
      type: "image",
      fileId: p.fileId,
      status: "saved",
      x: p.origin.x,
      y: p.origin.y,
      width: w,
      height: h,
      ...group,
      customData: {
        ...(p.runId ? { agentRunId: p.runId } : {}),
        kind: "picture",
        title: p.title,
      },
    } as unknown as ExcalidrawElementSkeleton,
  ];
  if (!p.caption) return { skeleton, bounds: { w, h } };

  skeleton.push({
    type: "text",
    text: p.caption,
    // A centred text is anchored by its middle, so this is the picture's centre, not its left edge.
    x: p.origin.x + w / 2,
    y: p.origin.y + h + CAPTION_GAP,
    width: w,
    textAlign: "center",
    fontSize: 16,
    fontFamily: FONT_CLEAN,
    ...group,
    ...(p.runId ? { customData: { agentRunId: p.runId } } : {}),
  } as unknown as ExcalidrawElementSkeleton);
  return { skeleton, bounds: { w, h: h + CAPTION_GAP + CAPTION_HEIGHT } };
}
