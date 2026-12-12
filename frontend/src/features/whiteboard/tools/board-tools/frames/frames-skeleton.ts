import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import {
  CLEAN,
  FONT_CLEAN,
  PALETTE,
  ROUNDED,
  TYPE,
} from "../../utils/diagram-style";
import { defaultNewId } from "../diagram/diagram-skeleton";

export interface FrameSpec {
  title: string;
  notes?: string[];
}

const FRAME_W = 280;
const MIN_H = 320;
const GAP = 40;
const PAD = 16;
const NOTE_H = 64;
const NOTE_GAP = 12;
/** Empty room kept under the notes, so the user can add more. */
const SPARE = 80;

/**
 * A set of titled frames in a row or a column, with optional starter sticky notes inside. Every frame is
 * as tall as the fullest one, so the set reads as one board. A frame with no notes stays empty.
 */
export function buildFramesSkeleton(p: {
  frames: FrameSpec[];
  direction: "row" | "column";
  origin: { x: number; y: number };
  runId?: string;
  newId?: (name: string) => string;
}): {
  skeleton: ExcalidrawElementSkeleton[];
  size: { w: number; h: number };
  frameIds: string[];
} {
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const skeleton: ExcalidrawElementSkeleton[] = [];
  const frameIds: string[] = [];

  const fullest = Math.max(0, ...p.frames.map((f) => f.notes?.length ?? 0));
  const height = Math.max(MIN_H, PAD + fullest * (NOTE_H + NOTE_GAP) + SPARE);

  p.frames.forEach((spec, i) => {
    const x =
      p.direction === "row" ? p.origin.x + i * (FRAME_W + GAP) : p.origin.x;
    const y =
      p.direction === "row" ? p.origin.y : p.origin.y + i * (height + GAP);
    const children: string[] = [];

    (spec.notes ?? []).forEach((text, n) => {
      const id = newId(`frame${i}-note${n}`);
      children.push(id);
      skeleton.push({
        type: "rectangle",
        id,
        x: x + PAD,
        y: y + PAD + n * (NOTE_H + NOTE_GAP),
        width: FRAME_W - PAD * 2,
        height: NOTE_H,
        ...CLEAN,
        strokeWidth: 1,
        fillStyle: "solid",
        backgroundColor: PALETTE.yellow.fill,
        strokeColor: PALETTE.yellow.stroke,
        roundness: ROUNDED,
        label: {
          text,
          fontFamily: FONT_CLEAN,
          fontSize: TYPE.label,
          strokeColor: PALETTE.yellow.ink,
        },
        customData: { ...tag, kind: "sticky" },
      } as ExcalidrawElementSkeleton);
    });

    const frameId = newId(`frame${i}`);
    frameIds.push(frameId);
    skeleton.push({
      type: "frame",
      id: frameId,
      name: spec.title,
      children,
      x,
      y,
      width: FRAME_W,
      height,
      customData: tag,
    } as ExcalidrawElementSkeleton);
  });

  const n = p.frames.length;
  const size =
    p.direction === "row"
      ? { w: n * FRAME_W + (n - 1) * GAP, h: height }
      : { w: FRAME_W, h: n * height + (n - 1) * GAP };
  return { skeleton, size, frameIds };
}
