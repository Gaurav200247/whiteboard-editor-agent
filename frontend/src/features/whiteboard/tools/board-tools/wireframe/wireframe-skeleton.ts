import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import { CLEAN, FONT_CLEAN, ROUNDED } from "../../utils/diagram-style";
import { FRAME_PADDING, defaultNewId } from "../diagram/diagram-skeleton";

export type WireframeDevice = "phone" | "tablet" | "browser";

/** One thing on a screen. Which fields matter depends on the type; the rest are ignored. */
export interface WireframeComponent {
  type: string;
  text?: string;
  label?: string;
  title?: string;
  placeholder?: string;
  variant?: "primary" | "secondary";
  style?: "heading" | "body" | "muted";
  left?: "back" | "menu" | "close";
  right?: string;
  height?: "small" | "medium" | "large";
  items?: string[];
  active?: number;
  on?: boolean;
  checked?: boolean;
  children?: WireframeComponent[];
}

export const DEVICE_WIDTH: Record<WireframeDevice, number> = {
  phone: 360,
  tablet: 600,
  browser: 960,
};
const MIN_HEIGHT: Record<WireframeDevice, number> = {
  phone: 640,
  tablet: 760,
  browser: 560,
};
const CHROME_H = 44;
const HEADER_H = 52;
const NAV_H = 56;
const PAD = 16;
const GAP = 12;
const IMAGE_H = { small: 80, medium: 140, large: 220 } as const;
const LINE = 1.25;

const INK = "#212529";
const BODY = "#343a40";
const MUTED = "#868e96";
const BORDER = "#ced4da";
const SOFT = "#f8f9fa";
const BAR = "#f1f3f5";
const ACCENT = "#1971c2";
const ACTIVE_FILL = "#e7f5ff";

const TEXT_SIZE = { heading: 22, body: 16, muted: 14 } as const;

/** Breaks text into lines that fit a width, by a rough character width: the board has no text measuring before drawing. */
function wrap(text: string, width: number, size: number): string[] {
  const perLine = Math.max(4, Math.floor(width / (size * 0.55)));
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length > perLine) {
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

const textWidth = (text: string, size: number) =>
  Math.ceil(Math.max(...text.split("\n").map((l) => l.length)) * size * 0.55);

/**
 * One screen as Excalidraw skeletons: a phone, tablet or browser outline, a
 * pinned header and nav bar, and the components stacked in between. Plain
 * geometry with fixed row heights, so the same description always draws the same.
 */
export function buildWireframeSkeleton(p: {
  device: WireframeDevice;
  components: WireframeComponent[];
  origin: { x: number; y: number };
  title?: string;
  runId?: string;
  newId?: (name: string) => string;
}): { skeleton: ExcalidrawElementSkeleton[]; size: { w: number; h: number } } {
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const skeleton: ExcalidrawElementSkeleton[] = [];
  const ids: string[] = [];
  const { x: left, y: top } = p.origin;
  const width = DEVICE_WIDTH[p.device];
  const chrome = p.device === "browser" ? CHROME_H : 0;

  const add = (name: string, el: Record<string, unknown>): void => {
    const id = newId(name);
    ids.push(id);
    skeleton.push({
      id,
      ...el,
      customData: tag,
    } as unknown as ExcalidrawElementSkeleton);
  };

  const box = (
    name: string,
    r: { x: number; y: number; w: number; h: number },
    o: {
      fill?: string;
      stroke?: string;
      label?: string;
      color?: string;
      size?: number;
      align?: "left" | "center";
      round?: boolean;
    } = {},
  ) =>
    add(name, {
      type: "rectangle",
      x: r.x,
      y: r.y,
      width: r.w,
      height: r.h,
      ...CLEAN,
      strokeWidth: 1,
      fillStyle: "solid",
      backgroundColor: o.fill ?? "transparent",
      strokeColor: o.stroke ?? BORDER,
      ...(o.round === false ? {} : { roundness: ROUNDED }),
      ...(o.label
        ? {
            label: {
              text: o.label,
              fontFamily: FONT_CLEAN,
              fontSize: o.size ?? 16,
              strokeColor: o.color ?? BODY,
              textAlign: o.align ?? "center",
            },
          }
        : {}),
    });

  const text = (
    name: string,
    t: string,
    x: number,
    y: number,
    size: number,
    color: string,
    w?: number,
  ): number => {
    const lines = w ? wrap(t, w, size) : t.split("\n");
    const body = lines.join("\n");
    const h = Math.ceil(lines.length * size * LINE);
    add(name, {
      type: "text",
      x,
      y,
      text: body,
      fontSize: size,
      fontFamily: FONT_CLEAN,
      strokeColor: color,
      width: Math.min(w ?? Infinity, textWidth(body, size)),
      height: h,
    });
    return h;
  };

  /** Draws one component at (x, y) in a column of the given width and returns its height. */
  const place = (
    c: WireframeComponent,
    x: number,
    y: number,
    w: number,
    k: string,
  ): number => {
    switch (c.type) {
      case "text": {
        const size = TEXT_SIZE[c.style ?? "body"];
        return text(
          k,
          c.text ?? "",
          x,
          y,
          size,
          c.style === "muted" ? MUTED : c.style === "heading" ? INK : BODY,
          w,
        );
      }
      case "input": {
        text(`${k}-label`, c.label ?? "", x, y, 14, "#495057");
        box(
          k,
          { x, y: y + 22, w, h: 40 },
          {
            fill: "#ffffff",
            label: c.placeholder,
            color: "#adb5bd",
            align: "left",
            size: 15,
          },
        );
        return 62;
      }
      case "button": {
        const primary = (c.variant ?? "primary") === "primary";
        box(
          k,
          { x, y, w, h: 44 },
          {
            fill: primary ? ACCENT : "#ffffff",
            stroke: ACCENT,
            label: c.label,
            color: primary ? "#ffffff" : ACCENT,
          },
        );
        return 44;
      }
      case "image": {
        const h = IMAGE_H[c.height ?? "medium"];
        box(
          k,
          { x, y, w, h },
          { fill: "#e9ecef", label: c.label ?? "Image", color: MUTED },
        );
        return h;
      }
      case "list": {
        const items = c.items ?? [];
        box(k, { x, y, w, h: items.length * 44 }, { fill: "#ffffff" });
        items.forEach((item, i) => {
          text(`${k}-${i}`, item, x + 12, y + i * 44 + 12, 16, BODY, w - 24);
          if (i > 0) {
            add(`${k}-rule${i}`, {
              type: "line",
              x: x + 1,
              y: y + i * 44,
              width: w - 2,
              height: 0,
              points: [
                [0, 0],
                [w - 2, 0],
              ],
              roughness: 0,
              strokeWidth: 1,
              strokeColor: "#e9ecef",
            });
          }
        });
        return items.length * 44;
      }
      case "tabs": {
        const items = c.items ?? [];
        const each = w / items.length;
        items.forEach((item, i) => {
          const on = i === c.active;
          box(
            `${k}-${i}`,
            { x: x + i * each, y, w: each, h: 40 },
            {
              fill: on ? ACTIVE_FILL : SOFT,
              stroke: on ? ACCENT : BORDER,
              label: item,
              color: on ? ACCENT : "#495057",
              round: false,
            },
          );
        });
        return 40;
      }
      case "card": {
        const lines = c.text ? wrap(c.text, w - 28, 14) : [];
        const h = Math.max(
          64,
          12 +
            22 +
            (lines.length ? 6 + Math.ceil(lines.length * 14 * LINE) : 0) +
            14,
        );
        box(k, { x, y, w, h }, { fill: SOFT });
        text(`${k}-title`, c.title ?? "", x + 14, y + 12, 16, INK, w - 28);
        if (lines.length)
          text(`${k}-text`, lines.join("\n"), x + 14, y + 40, 14, MUTED);
        return h;
      }
      case "toggle": {
        text(`${k}-label`, c.label ?? "", x, y + 6, 16, BODY, w - 60);
        box(
          `${k}-track`,
          { x: x + w - 44, y: y + 4, w: 44, h: 24 },
          { fill: c.on ? ACCENT : BORDER, stroke: c.on ? ACCENT : BORDER },
        );
        add(`${k}-knob`, {
          type: "ellipse",
          x: x + w - (c.on ? 24 : 42),
          y: y + 7,
          width: 18,
          height: 18,
          ...CLEAN,
          strokeWidth: 1,
          fillStyle: "solid",
          backgroundColor: "#ffffff",
          strokeColor: "#ffffff",
        });
        return 32;
      }
      case "checkbox": {
        box(
          `${k}-box`,
          { x, y: y + 2, w: 22, h: 22 },
          {
            fill: c.checked ? ACCENT : "#ffffff",
            stroke: c.checked ? ACCENT : "#868e96",
            label: c.checked ? "✓" : undefined,
            color: "#ffffff",
            size: 14,
          },
        );
        text(`${k}-label`, c.label ?? "", x + 32, y + 3, 16, BODY, w - 32);
        return 28;
      }
      case "avatar": {
        add(k, {
          type: "ellipse",
          x,
          y,
          width: 56,
          height: 56,
          ...CLEAN,
          strokeWidth: 1,
          fillStyle: "solid",
          backgroundColor: "#dee2e6",
          strokeColor: "#adb5bd",
        });
        if (c.label)
          text(`${k}-label`, c.label, x + 68, y + 18, 16, BODY, w - 68);
        return 56;
      }
      case "divider": {
        add(k, {
          type: "line",
          x,
          y: y + 4,
          width: w,
          height: 0,
          points: [
            [0, 0],
            [w, 0],
          ],
          roughness: 0,
          strokeWidth: 1,
          strokeColor: BORDER,
        });
        return 9;
      }
      case "row": {
        const kids = c.children ?? [];
        const each = (w - GAP * (kids.length - 1)) / kids.length;
        return Math.max(
          0,
          ...kids.map((kid, i) =>
            place(kid, x + i * (each + GAP), y, each, `${k}-${i}`),
          ),
        );
      }
      default:
        return 0;
    }
  };

  const header =
    p.components[0]?.type === "header" ? p.components[0] : undefined;
  const nav =
    p.components.at(-1)?.type === "nav" ? p.components.at(-1) : undefined;
  const body = p.components.filter((c) => c !== header && c !== nav);

  // Content height first, so the device can be drawn around it.
  const flowTop = top + chrome + (header ? HEADER_H : 0) + PAD;
  const contentW = width - PAD * 2;
  let cursor = flowTop;
  const probe = skeleton.length;
  body.forEach((c, i) => {
    cursor += place(c, left + PAD, cursor, contentW, `c${i}`) + GAP;
  });
  const flowBottom = cursor - GAP + PAD;
  const height = Math.max(
    MIN_HEIGHT[p.device],
    flowBottom - top + (nav ? NAV_H : 0),
  );
  const flowElements = skeleton.splice(probe);
  const flowIds = ids.splice(ids.length - flowElements.length);

  // The device goes first so everything else draws on top of it.
  box(
    "device",
    { x: left, y: top, w: width, h: height },
    { fill: "#ffffff", stroke: "#343a40", round: true },
  );
  if (p.device === "browser") {
    box(
      "chrome",
      { x: left, y: top, w: width, h: CHROME_H },
      { fill: "#e9ecef", stroke: BORDER, round: false },
    );
    ["#ff6b6b", "#ffd43b", "#51cf66"].forEach((color, i) =>
      add(`dot${i}`, {
        type: "ellipse",
        x: left + 16 + i * 20,
        y: top + 16,
        width: 12,
        height: 12,
        ...CLEAN,
        strokeWidth: 1,
        fillStyle: "solid",
        backgroundColor: color,
        strokeColor: color,
      }),
    );
    const slug = (p.title ?? "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    box(
      "url",
      { x: left + 90, y: top + 9, w: width - 106, h: 26 },
      {
        fill: "#ffffff",
        label: `https://example.com/${slug}`,
        color: MUTED,
        size: 14,
        align: "left",
      },
    );
  }
  if (header) {
    const y = top + chrome;
    box(
      "header",
      { x: left, y, w: width, h: HEADER_H },
      { fill: BAR, label: header.text, color: INK, size: 18, round: false },
    );
    const icon = header.left
      ? { back: "‹", menu: "☰", close: "✕" }[header.left]
      : undefined;
    if (icon) text("header-left", icon, left + PAD, y + 12, 22, INK);
    if (header.right)
      text(
        "header-right",
        header.right,
        left + width - PAD - textWidth(header.right, 16),
        y + 16,
        16,
        ACCENT,
      );
  }
  skeleton.push(...flowElements);
  ids.push(...flowIds);
  if (nav) {
    const items = nav.items ?? [];
    const y = top + height - NAV_H;
    box(
      "nav",
      { x: left, y, w: width, h: NAV_H },
      { fill: SOFT, round: false },
    );
    const each = width / items.length;
    items.forEach((item, i) => {
      const on = i === nav.active;
      box(
        `nav-${i}`,
        { x: left + i * each, y, w: each, h: NAV_H },
        {
          stroke: "transparent",
          label: item,
          color: on ? ACCENT : MUTED,
          size: 14,
          round: false,
        },
      );
    });
  }

  const size = { w: width, h: height };
  if (p.title) {
    skeleton.push({
      type: "frame",
      name: p.title,
      children: [...ids],
      x: left - FRAME_PADDING.x,
      y: top - FRAME_PADDING.top,
      width: size.w + FRAME_PADDING.x * 2,
      height: size.h + FRAME_PADDING.top + FRAME_PADDING.bottom,
      customData: tag,
    } as ExcalidrawElementSkeleton);
  }
  return { skeleton, size };
}
