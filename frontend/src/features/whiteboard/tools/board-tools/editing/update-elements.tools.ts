import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ToolContext, WriteResult } from "../../types";
import { buildSceneIndex, type BoardItem } from "../../utils";
import { touch } from "../../utils/touch";
import { FONT_CLEAN, FONT_SKETCH } from "../../utils/diagram-style";
import { NOTHING_LEFT, tryResolve } from "./targets";
import { makeWriteHandler } from "./write-context";

export interface Update {
  id: string;
  label?: string;
  strokeColor?: string;
  backgroundColor?: string;
  strokeStyle?: "solid" | "dashed" | "dotted";
  /** clean: straight lines and a plain typeface; sketch: hand-drawn. */
  look?: "clean" | "sketch";
}

const PADDING = 10;
const DEFAULT_FONT_SIZE = 20;
const LINE_HEIGHT = 1.25;
const CHAR_WIDTH = 0.55;

/** A shape with nothing to rename: there is no bound text, and creating one needs Excalidraw internals. */
class NoTextError extends Error {}

interface TextLike {
  type: string;
  id: string;
  isDeleted?: boolean;
  containerId?: string | null;
  fontSize?: number;
}

/** Greedy word wrap to a character budget; a word longer than the budget keeps its own line. */
function wrap(text: string, maxChars: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > maxChars) {
        lines.push(line);
        line = word;
      } else {
        line = line ? `${line} ${word}` : word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function replace(
  elements: ExcalidrawElement[],
  patches: Map<string, Record<string, unknown>>,
): ExcalidrawElement[] {
  return elements.map((e) => {
    const patch = patches.get(e.id);
    return patch ? touch(e, patch) : e;
  });
}

function setLabel(
  elements: ExcalidrawElement[],
  item: BoardItem,
  label: string,
): ExcalidrawElement[] {
  if (item.type === "frame")
    return replace(elements, new Map([[item.rawId, { name: label }]]));

  if (item.type === "text") {
    const fontSize =
      (item.raw as unknown as TextLike).fontSize ?? DEFAULT_FONT_SIZE;
    const lines = label.split("\n");
    const width =
      Math.max(...lines.map((l) => l.length)) * fontSize * CHAR_WIDTH;
    return replace(
      elements,
      new Map([
        [
          item.rawId,
          {
            text: label,
            originalText: label,
            width,
            height: lines.length * fontSize * LINE_HEIGHT,
          },
        ],
      ]),
    );
  }

  const textEl = elements.find((e) => {
    const t = e as unknown as TextLike;
    return t.type === "text" && t.containerId === item.rawId && !t.isDeleted;
  });
  if (!textEl) {
    throw new NoTextError(
      `"${item.label || item.type}" has no text to change.`,
    );
  }

  const container = item.raw;
  const fontSize =
    (textEl as unknown as TextLike).fontSize ?? DEFAULT_FONT_SIZE;
  const charWidth = fontSize * CHAR_WIDTH;
  const lineHeight = fontSize * LINE_HEIGHT;
  const maxChars = Math.max(
    4,
    Math.floor((container.width - PADDING * 2) / charWidth),
  );
  const lines = wrap(label, maxChars);
  const textWidth = Math.min(
    container.width - PADDING * 2,
    Math.max(...lines.map((l) => l.length)) * charWidth,
  );
  const textHeight = lines.length * lineHeight;

  const patches = new Map<string, Record<string, unknown>>();
  if (item.type === "arrow") {
    patches.set(textEl.id, {
      text: lines.join("\n"),
      originalText: label,
      width: textWidth,
      height: textHeight,
    });
  } else {
    const height = Math.max(container.height, textHeight + PADDING * 2);
    patches.set(textEl.id, {
      text: lines.join("\n"),
      originalText: label,
      width: textWidth,
      height: textHeight,
      x: container.x + (container.width - textWidth) / 2,
      y: container.y + (height - textHeight) / 2,
    });
    if (height > container.height) patches.set(container.id, { height });
  }
  return replace(elements, patches);
}

function applyUpdate(
  elements: ExcalidrawElement[],
  item: BoardItem,
  u: Update,
): ExcalidrawElement[] {
  let next = elements;
  if (u.label !== undefined) next = setLabel(next, item, String(u.label));

  const patch: Record<string, unknown> = {};
  if (u.strokeColor) patch.strokeColor = u.strokeColor;
  if (u.backgroundColor) {
    patch.backgroundColor = u.backgroundColor;
    const before = item.raw.backgroundColor;
    // A transparent shape needs a solid fill for a new background to show.
    if (!before || before === "transparent") patch.fillStyle = "solid";
  }
  if (u.strokeStyle) patch.strokeStyle = u.strokeStyle;
  const patches = new Map<string, Record<string, unknown>>();
  if (u.look) {
    patch.roughness = u.look === "clean" ? 0 : 1;
    const fontFamily = u.look === "clean" ? FONT_CLEAN : FONT_SKETCH;
    if (item.type === "text") patch.fontFamily = fontFamily;
    for (const e of next) {
      const t = e as unknown as TextLike;
      if (t.type === "text" && t.containerId === item.rawId && !t.isDeleted)
        patches.set(e.id, { fontFamily });
    }
  }
  if (Object.keys(patch).length)
    patches.set(item.rawId, { ...(patches.get(item.rawId) ?? {}), ...patch });
  return patches.size ? replace(next, patches) : next;
}

/** Renames and recolours elements. Ids that vanished since the agent looked are skipped and reported. */
export function updateElements(
  ctx: ToolContext,
  args: { updates: Update[] },
): WriteResult {
  if (!Array.isArray(args.updates))
    throw new Error('"updates" must be a list.');
  const index = buildSceneIndex(ctx.elements);
  let elements = [...ctx.elements];
  const changed = new Map<string, string>();
  const skipped: string[] = [];
  const cannotLabel: Array<{ id: string; message: string }> = [];

  for (const u of args.updates) {
    const item = tryResolve(index, u.id);
    if (!item) {
      skipped.push(u.id);
      continue;
    }
    try {
      elements = applyUpdate(elements, item, u);
      changed.set(item.alias, item.label);
    } catch (err) {
      if (!(err instanceof NoTextError)) throw err;
      // One shape that cannot be renamed must not discard the changes the user approved for the others.
      cannotLabel.push({ id: item.alias, message: err.message });
      if (u.strokeColor || u.backgroundColor) {
        elements = applyUpdate(elements, item, { ...u, label: undefined });
        changed.set(item.alias, item.label);
      }
    }
  }
  if (!changed.size) {
    throw cannotLabel.length
      ? new NoTextError(cannotLabel[0].message)
      : new Error(NOTHING_LEFT);
  }

  return {
    elements,
    changedIds: [...changed.keys()],
    createdIds: [],
    summary: {
      skipped,
      cannotLabel: cannotLabel.map((c) => c.id),
      changed: [...changed].map(([id, label]) => ({ id, label })),
    },
  };
}

export const updateElementsTool = makeWriteHandler(updateElements);
