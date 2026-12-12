import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import {
  CLEAN,
  EDGE_INK,
  FONT_CLEAN,
  TYPE,
  ROUNDED,
  nodeStyle,
} from "../../utils/diagram-style";
import { FRAME_PADDING, defaultNewId } from "./diagram-skeleton";

export interface SequenceParticipant {
  id: string;
  label: string;
  kind?: string;
  color?: string;
}

export interface SequenceMessage {
  from: string;
  to: string;
  label?: string;
  /** sync is a call (solid, filled head), reply is dashed, async is solid with an open head, self loops back. */
  kind?: "sync" | "reply" | "async" | "self";
}

const HEADER_H = 56;
const FIRST_MESSAGE_GAP = 56;
const MESSAGE_STEP = 56;
const SELF_EXTRA = 20;
const SELF_LOOP = { w: 56, h: 30 };
const SELF_LABEL_GAP = 10;
const TAIL = 40;
const MIN_GAP = 200;
const LIFELINE_COLOR = "#868e96";

const boxWidth = (label: string) =>
  Math.min(240, Math.max(120, 9 * label.length + 40));

/**
 * A sequence diagram as Excalidraw skeletons: participants across the top,
 * a dashed lifeline under each, and the messages as horizontal arrows between
 * lifelines, top to bottom in the order given. Plain geometry, no layout engine.
 */
export function buildSequenceSkeleton(p: {
  participants: SequenceParticipant[];
  messages: SequenceMessage[];
  origin: { x: number; y: number };
  title?: string;
  runId?: string;
  newId?: (name: string) => string;
}): {
  skeleton: ExcalidrawElementSkeleton[];
  size: { w: number; h: number };
  participantIds: Record<string, string>;
} {
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const skeleton: ExcalidrawElementSkeleton[] = [];
  const participantIds: Record<string, string> = {};

  // Centres of the lifelines, left to right, with room for both boxes and a gap.
  const widths = p.participants.map((x) => boxWidth(x.label));
  const centres: number[] = [];
  p.participants.forEach((_, i) => {
    centres.push(
      i === 0
        ? p.origin.x + widths[0] / 2
        : centres[i - 1] +
            Math.max(MIN_GAP, widths[i - 1] / 2 + widths[i] / 2 + 90),
    );
  });
  const centreOf = new Map(p.participants.map((x, i) => [x.id, centres[i]]));

  const lifelineTop = p.origin.y + HEADER_H;
  let cursor = lifelineTop + FIRST_MESSAGE_GAP;
  const messageYs = p.messages.map((m) => {
    const y = cursor;
    cursor += MESSAGE_STEP + (m.kind === "self" ? SELF_EXTRA : 0);
    return y;
  });
  const lifelineLength =
    cursor - lifelineTop - MESSAGE_STEP + TAIL + MESSAGE_STEP / 2;
  const children: string[] = [];

  p.participants.forEach((part, i) => {
    const style = nodeStyle({
      kind: part.kind ?? "service",
      color: part.color,
    });
    const id = newId(part.id);
    participantIds[part.id] = id;
    children.push(id);
    skeleton.push({
      type: style.shape === "sticky" ? "rectangle" : style.shape,
      id,
      x: centres[i] - widths[i] / 2,
      y: p.origin.y,
      width: widths[i],
      height: HEADER_H,
      ...CLEAN,
      fillStyle: "solid",
      backgroundColor: style.fill,
      strokeColor: style.stroke,
      ...(style.shape === "rectangle" ? { roundness: ROUNDED } : {}),
      label: {
        text: part.label,
        fontFamily: FONT_CLEAN,
        fontSize: TYPE.label,
        strokeColor: style.ink,
      },
      customData: tag,
    } as ExcalidrawElementSkeleton);
  });

  p.participants.forEach((part, i) => {
    const id = newId(`${part.id}-lifeline`);
    children.push(id);
    skeleton.push({
      type: "line",
      id,
      x: centres[i],
      y: lifelineTop,
      width: 0,
      height: lifelineLength,
      points: [
        [0, 0],
        [0, lifelineLength],
      ],
      roughness: 0,
      strokeWidth: 1,
      strokeStyle: "dashed",
      strokeColor: LIFELINE_COLOR,
      customData: tag,
    } as unknown as ExcalidrawElementSkeleton);
  });

  p.messages.forEach((m, i) => {
    const fromX = centreOf.get(m.from);
    const toX = centreOf.get(m.to);
    if (fromX === undefined)
      throw new Error(`Unknown participant "${m.from}" in a message.`);
    if (toX === undefined)
      throw new Error(`Unknown participant "${m.to}" in a message.`);
    const kind = m.from === m.to ? "self" : (m.kind ?? "sync");
    const id = newId(`message${i}`);
    children.push(id);
    const points: Array<[number, number]> =
      kind === "self"
        ? [
            [0, 0],
            [SELF_LOOP.w, 0],
            [SELF_LOOP.w, SELF_LOOP.h],
            [0, SELF_LOOP.h],
          ]
        : [
            [0, 0],
            [toX - fromX, 0],
          ];
    skeleton.push({
      type: "arrow",
      id,
      x: fromX,
      y: messageYs[i],
      width: Math.max(...points.map((pt) => Math.abs(pt[0]))),
      height: kind === "self" ? SELF_LOOP.h : 0,
      points,
      ...CLEAN,
      strokeStyle: kind === "reply" ? "dashed" : "solid",
      startArrowhead: null,
      endArrowhead: kind === "sync" || kind === "self" ? "triangle" : "arrow",
      // A label centred on a small loop would cover it, so a self message's label sits beside the loop instead.
      ...(m.label && kind !== "self"
        ? {
            label: {
              text: m.label,
              fontFamily: FONT_CLEAN,
              fontSize: TYPE.small,
              strokeColor: EDGE_INK,
            },
          }
        : {}),
      customData: tag,
    } as unknown as ExcalidrawElementSkeleton);
    if (m.label && kind === "self") {
      const textId = newId(`message${i}-label`);
      children.push(textId);
      skeleton.push({
        type: "text",
        id: textId,
        x: fromX + SELF_LOOP.w + SELF_LABEL_GAP,
        y: messageYs[i] + SELF_LOOP.h / 2 - 10,
        text: m.label,
        fontFamily: FONT_CLEAN,
        fontSize: TYPE.small,
        strokeColor: EDGE_INK,
        customData: tag,
      } as unknown as ExcalidrawElementSkeleton);
    }
  });

  const selfLabelRoom = p.messages.some(
    (m) => m.kind === "self" || m.from === m.to,
  )
    ? 180
    : 0;
  const lastRight = Math.max(
    ...p.participants.map((_, i) => centres[i] + widths[i] / 2),
    centres[centres.length - 1] + SELF_LOOP.w + selfLabelRoom,
  );
  const size = { w: lastRight - p.origin.x, h: HEADER_H + lifelineLength };

  if (p.title) {
    skeleton.push({
      type: "frame",
      name: p.title,
      children,
      x: p.origin.x - FRAME_PADDING.x,
      y: p.origin.y - FRAME_PADDING.top,
      width: size.w + FRAME_PADDING.x * 2,
      height: size.h + FRAME_PADDING.top + FRAME_PADDING.bottom,
      customData: tag,
    } as ExcalidrawElementSkeleton);
  }
  return { skeleton, size, participantIds };
}
