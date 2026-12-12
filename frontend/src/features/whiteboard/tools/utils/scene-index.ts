import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { normalizeText } from "./normalize-text";

export type ItemType =
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "text"
  | "sticky"
  | "frame"
  | "arrow"
  | "line"
  | "image"
  | "other";

/** One thing on the board as the agent sees it: a short id, a label and where it sits. */
export interface BoardItem {
  alias: string;
  rawId: string;
  type: ItemType;
  label: string;
  /** Name of the frame it is in, or null. */
  frame: string | null;
  color: string;
  raw: ExcalidrawElement;
}

/** An arrow between two items (aliases), or a loose end (null). */
export interface ArrowLink {
  alias: string;
  from: string | null;
  to: string | null;
  label: string;
}

export interface SceneIndex {
  items: BoardItem[];
  byAlias: Map<string, BoardItem>;
  /** Raw element id to alias; bound text maps to its container alias. */
  rawToAlias: Map<string, string>;
  arrows: ArrowLink[];
  frames: BoardItem[];
}

interface Loose {
  id: string;
  type: string;
  isDeleted?: boolean;
  containerId?: string | null;
  frameId?: string | null;
  name?: string | null;
  text?: string;
  originalText?: string;
  startBinding?: { elementId: string } | null;
  endBinding?: { elementId: string } | null;
  backgroundColor?: string;
  strokeColor?: string;
  customData?: { kind?: string; title?: string };
}

const ALIAS_PATTERN = /^el_[0-9a-f]{8}$/;

function fnv1a(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** A short, stable id for an element: the same raw id always gives the same alias. */
export function toAlias(rawId: string): string {
  return `el_${fnv1a(rawId)}`;
}

/** The natural alias, or a salted one when another element already has it. */
export function uniqueAlias(rawId: string, taken: ReadonlySet<string>): string {
  let alias = toAlias(rawId);
  for (let n = 1; taken.has(alias); n++) alias = `el_${fnv1a(`${rawId}#${n}`)}`;
  return alias;
}

const clean = (text: string | undefined): string =>
  (text ?? "").replace(/\s*\n\s*/g, " ").trim();

function itemType(e: Loose): ItemType {
  switch (e.type) {
    case "rectangle":
      return e.customData?.kind === "sticky" ? "sticky" : "rectangle";
    case "ellipse":
    case "diamond":
    case "text":
    case "arrow":
    case "line":
    case "image":
      return e.type;
    case "frame":
    case "magicframe":
      return "frame";
    default:
      return "other";
  }
}

export function buildSceneIndex(
  elements: readonly ExcalidrawElement[],
): SceneIndex {
  const all = elements as unknown as Loose[];
  const present = new Set(all.map((e) => e.id));
  const live = all.filter((e) => !e.isDeleted);

  const textByContainer = new Map<string, string>();
  for (const e of live) {
    if (e.type === "text" && e.containerId) {
      textByContainer.set(e.containerId, clean(e.originalText ?? e.text));
    }
  }
  const frameNames = new Map<string, string>();
  for (const e of live) {
    if (itemType(e) === "frame") {
      frameNames.set(e.id, clean(e.name ?? "") || "Untitled frame");
    }
  }

  const items: BoardItem[] = [];
  const byAlias = new Map<string, BoardItem>();
  const rawToAlias = new Map<string, string>();
  const taken = new Set<string>();

  for (const e of live) {
    // The plain parts a generated design is built from (pill ends, hairlines, status-bar bits) are not elements to work with.
    if (e.customData?.kind === "decor") continue;
    // An icon is decoration on its card, not an element the agent works with. Only a picture the agent added is one.
    if (e.type === "image" && e.customData?.kind !== "picture") continue;
    // Text inside a shape or on an arrow is the label of that element, not an element of its own.
    if (e.type === "text" && e.containerId && present.has(e.containerId)) {
      continue;
    }

    const type = itemType(e);
    const alias = uniqueAlias(e.id, taken);
    taken.add(alias);
    const label =
      type === "frame"
        ? (frameNames.get(e.id) ?? "")
        : type === "text"
          ? clean(e.originalText ?? e.text)
          : type === "image"
            ? clean(e.customData?.title)
            : (textByContainer.get(e.id) ?? "");
    const background = e.backgroundColor ?? "transparent";
    const item: BoardItem = {
      alias,
      rawId: e.id,
      type,
      label,
      frame: e.frameId ? (frameNames.get(e.frameId) ?? null) : null,
      color:
        background !== "transparent"
          ? background
          : (e.strokeColor ?? "#1e1e1e"),
      raw: e as unknown as ExcalidrawElement,
    };
    items.push(item);
    byAlias.set(alias, item);
    rawToAlias.set(e.id, alias);
  }
  for (const e of live) {
    const container = e.containerId ? rawToAlias.get(e.containerId) : undefined;
    if (e.type === "text" && container) rawToAlias.set(e.id, container);
  }

  const arrows: ArrowLink[] = items
    .filter((i) => i.type === "arrow")
    .map((i) => {
      const a = i.raw as unknown as Loose;
      return {
        alias: i.alias,
        from: a.startBinding
          ? (rawToAlias.get(a.startBinding.elementId) ?? null)
          : null,
        to: a.endBinding
          ? (rawToAlias.get(a.endBinding.elementId) ?? null)
          : null,
        label: i.label,
      };
    });

  return {
    items,
    byAlias,
    rawToAlias,
    arrows,
    frames: items.filter((i) => i.type === "frame"),
  };
}

const describe = (i: BoardItem) =>
  `${i.alias} (${i.label || i.type}${i.frame ? `, frame ${i.frame}` : ""})`;

/**
 * An element from an alias or a label. A label matches exactly first, then by
 * a unique partial match; two matches is an error that lists them, so an edit
 * never silently lands on the wrong box.
 */
export function resolveElement(index: SceneIndex, ref: string): BoardItem {
  const wanted = ref.trim();
  if (ALIAS_PATTERN.test(wanted)) {
    const hit = index.byAlias.get(wanted);
    if (hit) return hit;
    throw new Error(
      `No element "${wanted}". It may have been deleted; look the elements up again.`,
    );
  }

  const key = normalizeText(wanted);
  const named = index.items.filter(
    (i) => i.type !== "arrow" && i.type !== "line" && i.label,
  );
  const exact = named.filter((i) => normalizeText(i.label) === key);
  const partial = named.filter(
    (i) => key && normalizeText(i.label).includes(key),
  );

  for (const matches of [exact, partial]) {
    if (matches.length === 1) return matches[0];
    if (matches.length > 1) {
      throw new Error(
        `"${wanted}" is ambiguous: ${matches.map(describe).join(", ")}. Use an id.`,
      );
    }
  }

  const words = key.split(" ").filter(Boolean);
  const close = named
    .filter((i) => words.some((w) => normalizeText(i.label).includes(w)))
    .slice(0, 5)
    .map((i) => i.label);
  throw new Error(
    `No element "${wanted}".${close.length ? ` Close: ${close.join(", ")}.` : ""}`,
  );
}

/**
 * For placing something beside an element: like resolveElement, but a frame and a shape inside it
 * that share a name resolve to the frame, since the two sit in the same place. Other clashes still fail.
 */
export function resolveNear(index: SceneIndex, ref: string): BoardItem {
  try {
    return resolveElement(index, ref);
  } catch (err) {
    const key = normalizeText(ref.trim());
    const same = index.items.filter(
      (i) => i.label && normalizeText(i.label) === key,
    );
    const frame =
      same.length > 1 ? same.find((i) => i.type === "frame") : undefined;
    if (frame) return frame;
    throw err;
  }
}
