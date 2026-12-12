import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import { CLEAN, FONT_CLEAN } from "../../utils/diagram-style";
import { ICON_NAMES, iconFile, type IconFile } from "../../utils/icons";
import { defaultNewId, frameAround } from "../diagram/diagram-skeleton";
import {
  ACCENTS,
  NEUTRAL,
  SIZE,
  radius,
  type AccentName,
} from "./wireframe-theme";

export type WireframeDevice = "phone" | "tablet" | "browser";

/** One thing on a screen. Which fields matter depends on the type; the rest are ignored. */
export interface WireframeComponent {
  type: string;
  text?: string;
  label?: string;
  title?: string;
  placeholder?: string;
  variant?: "primary" | "secondary" | "outline";
  style?: "heading" | "body" | "muted" | "caption";
  left?: "back" | "menu" | "close";
  right?: string;
  height?: "small" | "medium" | "large";
  items?: string[];
  icons?: string[];
  details?: string[];
  icon?: string;
  active?: number;
  value?: number;
  on?: boolean;
  checked?: boolean;
  children?: WireframeComponent[];
}

export const DEVICE_WIDTH: Record<WireframeDevice, number> = {
  phone: 390,
  tablet: 640,
  browser: 1040,
};
const MIN_HEIGHT: Record<WireframeDevice, number> = {
  phone: 860,
  tablet: 880,
  browser: 660,
};
const BEZEL: Record<WireframeDevice, number> = {
  phone: 10,
  tablet: 14,
  browser: 0,
};
const PAD: Record<WireframeDevice, number> = {
  phone: 20,
  tablet: 28,
  browser: 56,
};
const GAP = 16;
const STATUS_H = 44;
const CHROME_H = 44;
const NAVBAR_H = 68;
const NAV_H = 64;
const FOOT_H = 72;
const HOME_ZONE = 28;
const LINE = 1.25;
const IMAGE_H = { small: 96, medium: 160, large: 240 } as const;

const PINNED = new Set(["header", "nav", "navbar", "footer", "fab"]);

/** The icon a label most likely wants, so the agent need not name one for every tab or row. */
const GUESS: Array<[RegExp, string]> = [
  [/home|feed|dashboard|overview/, "home"],
  [/search|explore|discover/, "search"],
  [/profile|account|\bme\b|user/, "profile"],
  [/setting/, "settings"],
  [/cart|bag|basket|shop/, "cart"],
  [/message|chat|inbox/, "message"],
  [/favou?rite|saved|likes?/, "heart"],
  [/notif|alert/, "notification"],
  [/order|package|shipping|deliver/, "package"],
  [/wallet|pay|billing|card/, "wallet"],
  [/calendar|schedule|booking/, "calendar"],
  [/stat|chart|report|analytic|insight/, "chart"],
  [/map|location|nearby|place/, "pin"],
  [/camera|photo/, "camera"],
  [/music|play|listen/, "music"],
  [/more|menu/, "menu"],
];
const guessIcon = (label: string): string =>
  GUESS.find(([re]) => re.test(label.toLowerCase()))?.[1] ?? "grid";
const pickIcon = (name: string | undefined, label: string): string =>
  name && ICON_NAMES.includes(name) ? name : guessIcon(label);

/** Breaks text into lines that fit a width, by a rough character width: the board cannot measure text before drawing. */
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
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * One screen as Excalidraw skeletons, drawn the way current apps and sites look: a phone with a bezel, status
 * bar and home indicator, or a browser window with a site navbar; large titles, rounded cards on a soft screen,
 * pill buttons, a floating tab bar. Plain geometry on an 8px grid, so the same description draws the same.
 */
export function buildWireframeSkeleton(p: {
  device: WireframeDevice;
  components: WireframeComponent[];
  origin: { x: number; y: number };
  title?: string;
  accent?: AccentName;
  runId?: string;
  newId?: (name: string) => string;
}): {
  skeleton: ExcalidrawElementSkeleton[];
  size: { w: number; h: number };
  files: IconFile[];
} {
  const newId = p.newId ?? defaultNewId;
  const tag = p.runId ? { agentRunId: p.runId } : {};
  const A = ACCENTS[p.accent ?? "indigo"];
  const skeleton: ExcalidrawElementSkeleton[] = [];
  const ids: string[] = [];
  const files = new Map<string, IconFile>();
  const { x: left, y: top } = p.origin;
  const W = DEVICE_WIDTH[p.device];
  const B = BEZEL[p.device];
  const browser = p.device === "browser";
  const pad = PAD[p.device];
  const sx = left + B;
  const sw = W - B * 2;
  const chrome = browser ? CHROME_H : 0;
  const cx0 = sx + pad;
  const cw = sw - pad * 2;
  let groupCount = 0;

  // ── drawing primitives ──────────────────────────────────────────────

  /** Adds one element. Decoration is tagged so the agent leaves it out of what it works with. */
  const add = (
    name: string,
    el: Record<string, unknown>,
    extra: Record<string, unknown> = { kind: "decor" },
    group?: string,
  ): void => {
    const id = newId(name);
    ids.push(id);
    skeleton.push({
      id,
      ...el,
      ...(group ? { groupIds: [group] } : {}),
      customData: { ...tag, ...extra },
    } as unknown as ExcalidrawElementSkeleton);
  };
  const nextGroup = () => `wf-group-${++groupCount}-${newId("g")}`;

  const rect = (
    name: string,
    r: Rect,
    o: { fill?: string; stroke?: string; round?: number; group?: string } = {},
  ) =>
    add(
      name,
      {
        type: "rectangle",
        x: r.x,
        y: r.y,
        width: r.w,
        height: r.h,
        ...CLEAN,
        strokeWidth: 1,
        fillStyle: "solid",
        backgroundColor: o.fill ?? "transparent",
        strokeColor: o.stroke ?? o.fill ?? "transparent",
        ...(o.round ? { roundness: radius(o.round) } : {}),
      },
      undefined,
      o.group,
    );

  const disc = (
    name: string,
    x: number,
    y: number,
    d: number,
    fill: string,
    stroke?: string,
    group?: string,
  ) =>
    add(
      name,
      {
        type: "ellipse",
        x,
        y,
        width: d,
        height: d,
        ...CLEAN,
        strokeWidth: 1,
        fillStyle: "solid",
        backgroundColor: fill,
        strokeColor: stroke ?? fill,
      },
      undefined,
      group,
    );

  /** A true pill: Excalidraw rounds a rectangle by at most a quarter of its height, so two discs cap a plain bar. */
  const pill = (name: string, r: Rect, fill: string, group?: string) => {
    if (r.w <= r.h) return disc(name, r.x, r.y, r.h, fill, undefined, group);
    disc(`${name}-l`, r.x, r.y, r.h, fill, undefined, group);
    disc(`${name}-r`, r.x + r.w - r.h, r.y, r.h, fill, undefined, group);
    rect(
      `${name}-m`,
      { x: r.x + r.h / 2, y: r.y, w: r.w - r.h, h: r.h },
      { fill, group },
    );
  };

  const hairline = (
    name: string,
    x: number,
    y: number,
    w: number,
    color: string = NEUTRAL.border,
  ) =>
    add(name, {
      type: "line",
      x,
      y,
      width: w,
      height: 0,
      points: [
        [0, 0],
        [w, 0],
      ],
      roughness: 0,
      strokeWidth: 1,
      strokeColor: color,
    });

  /** Text. A centred text is anchored by its middle, so `x` is the centre when `center` is set. Returns its height. */
  const text = (
    name: string,
    t: string,
    x: number,
    y: number,
    size: number,
    color: string,
    o: { w?: number; center?: boolean; group?: string } = {},
  ): number => {
    const lines = o.w ? wrap(t, o.w, size) : t.split("\n");
    const body = lines.join("\n");
    const h = Math.ceil(lines.length * size * LINE);
    add(
      name,
      {
        type: "text",
        x,
        y,
        text: body,
        fontSize: size,
        fontFamily: FONT_CLEAN,
        strokeColor: color,
        textAlign: o.center ? "center" : "left",
        width: Math.min(o.w ?? Infinity, textWidth(body, size)),
        height: h,
      },
      {},
      o.group,
    );
    return h;
  };

  const icon = (
    name: string,
    which: string,
    x: number,
    y: number,
    size: number,
    color: string,
    group?: string,
  ) => {
    const file = iconFile(which, color);
    files.set(file.id, file);
    add(
      name,
      {
        type: "image",
        fileId: file.id,
        status: "saved",
        x,
        y,
        width: size,
        height: size,
      },
      { kind: "icon" },
      group,
    );
  };

  /** A round tinted badge with an icon in the middle. */
  const iconBadge = (
    name: string,
    which: string,
    x: number,
    y: number,
    d: number,
  ) => {
    disc(`${name}-bg`, x, y, d, A.soft);
    icon(name, which, x + d * 0.27, y + d * 0.27, d * 0.46, A.main);
  };

  // ── components ──────────────────────────────────────────────────────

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
        const style = c.style ?? "body";
        const size =
          style === "heading"
            ? SIZE.title
            : style === "muted"
              ? SIZE.small
              : style === "caption"
                ? SIZE.tiny
                : SIZE.body;
        const color =
          style === "heading"
            ? NEUTRAL.text
            : style === "muted"
              ? NEUTRAL.muted
              : style === "caption"
                ? NEUTRAL.subtle
                : NEUTRAL.body;
        return text(k, c.text ?? "", x, y, size, color, { w });
      }
      case "input": {
        const labelH = c.label ? 22 : 0;
        if (c.label) text(`${k}-label`, c.label, x, y, 13, NEUTRAL.muted);
        rect(
          k,
          { x, y: y + labelH, w, h: 48 },
          { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 12 },
        );
        let tx = x + 16;
        if (c.icon) {
          icon(
            `${k}-icon`,
            pickIcon(c.icon, c.label ?? ""),
            x + 14,
            y + labelH + 14,
            20,
            NEUTRAL.subtle,
          );
          tx = x + 44;
        }
        if (c.placeholder)
          text(
            `${k}-hint`,
            c.placeholder,
            tx,
            y + labelH + 15,
            15,
            NEUTRAL.subtle,
          );
        return labelH + 48;
      }
      case "search": {
        pill(k, { x, y, w, h: 48 }, NEUTRAL.chip);
        icon(`${k}-icon`, "search", x + 16, y + 14, 20, NEUTRAL.muted);
        text(
          `${k}-hint`,
          c.placeholder ?? c.text ?? "Search",
          x + 46,
          y + 15,
          15,
          NEUTRAL.subtle,
        );
        return 48;
      }
      case "button": {
        const variant = c.variant ?? "primary";
        const g = nextGroup();
        let color: string = NEUTRAL.body;
        if (variant === "outline")
          rect(
            k,
            { x, y, w, h: 52 },
            { fill: NEUTRAL.surface, stroke: "#CBD5E1", round: 13, group: g },
          );
        else {
          pill(
            k,
            { x, y, w, h: 52 },
            variant === "primary" ? A.main : A.soft,
            g,
          );
          color = variant === "primary" ? "#ffffff" : A.ink;
        }
        text(`${k}-label`, c.label ?? "", x + w / 2, y + 16, SIZE.body, color, {
          center: true,
          group: g,
        });
        return 52;
      }
      case "image": {
        const h = IMAGE_H[c.height ?? "medium"];
        rect(k, { x, y, w, h }, { fill: A.tint, round: 20 });
        icon(`${k}-icon`, "image", x + w / 2 - 18, y + h / 2 - 26, 36, A.main);
        text(
          `${k}-label`,
          c.label ?? "Image",
          x + w / 2,
          y + h / 2 + 18,
          SIZE.small,
          A.ink,
          { center: true },
        );
        return h;
      }
      case "list": {
        const items = c.items ?? [];
        const rowH = 64;
        rect(
          k,
          { x, y, w, h: items.length * rowH },
          { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 16 },
        );
        const lead = !!c.icons?.length;
        items.forEach((item, i) => {
          const ry = y + i * rowH;
          const tx = x + 16 + (lead ? 52 : 0);
          if (lead)
            iconBadge(
              `${k}-${i}-icon`,
              pickIcon(c.icons?.[i], item),
              x + 14,
              ry + 12,
              40,
            );
          const detail = c.details?.[i];
          text(
            `${k}-${i}`,
            item,
            tx,
            ry + (detail ? 12 : 22),
            SIZE.body,
            NEUTRAL.text,
          );
          if (detail)
            text(`${k}-${i}-detail`, detail, tx, ry + 35, 13, NEUTRAL.muted);
          icon(
            `${k}-${i}-chev`,
            "chevron",
            x + w - 34,
            ry + 23,
            18,
            NEUTRAL.subtle,
          );
          if (i > 0) hairline(`${k}-${i}-rule`, tx, ry, x + w - 16 - tx);
        });
        return items.length * rowH;
      }
      case "tabs": {
        const items = c.items ?? [];
        rect(k, { x, y, w, h: 44 }, { fill: NEUTRAL.chip, round: 12 });
        const each = (w - 8) / items.length;
        items.forEach((item, i) => {
          const on = i === c.active;
          if (on)
            rect(
              `${k}-${i}-on`,
              { x: x + 4 + i * each, y: y + 4, w: each, h: 36 },
              { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 9 },
            );
          text(
            `${k}-${i}`,
            item,
            x + 4 + i * each + each / 2,
            y + 13,
            15,
            on ? A.ink : NEUTRAL.muted,
            { center: true },
          );
        });
        return 44;
      }
      case "chips": {
        let cx = x;
        (c.items ?? []).forEach((item, i) => {
          const cwid = Math.max(56, textWidth(item, SIZE.small) + 32);
          if (cx + cwid > x + w) return;
          const on = i === c.active;
          const g = nextGroup();
          pill(
            `${k}-${i}`,
            { x: cx, y, w: cwid, h: 34 },
            on ? A.main : NEUTRAL.chip,
            g,
          );
          text(
            `${k}-${i}-label`,
            item,
            cx + cwid / 2,
            y + 8,
            SIZE.small,
            on ? "#ffffff" : NEUTRAL.body,
            { center: true, group: g },
          );
          cx += cwid + 8;
        });
        return 34;
      }
      case "card": {
        const lines = c.text ? wrap(c.text, w - 36, SIZE.small) : [];
        const iconH = c.icon ? 56 : 0;
        const h = Math.max(
          72,
          18 +
            iconH +
            22 +
            (lines.length
              ? 6 + Math.ceil(lines.length * SIZE.small * 1.3)
              : 0) +
            18,
        );
        rect(
          k,
          { x, y, w, h },
          { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 20 },
        );
        if (c.icon)
          iconBadge(
            `${k}-icon`,
            pickIcon(c.icon, c.title ?? ""),
            x + 18,
            y + 18,
            44,
          );
        const ty = y + 18 + iconH;
        text(`${k}-title`, c.title ?? "", x + 18, ty, 17, NEUTRAL.text, {
          w: w - 36,
        });
        if (lines.length)
          text(
            `${k}-text`,
            lines.join("\n"),
            x + 18,
            ty + 28,
            SIZE.small,
            NEUTRAL.muted,
          );
        return h;
      }
      case "stat": {
        rect(
          k,
          { x, y, w, h: 92 },
          { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 16 },
        );
        text(`${k}-label`, c.title ?? "", x + 16, y + 16, 13, NEUTRAL.muted, {
          w: w - 32,
        });
        text(
          `${k}-value`,
          c.text ?? "",
          x + 16,
          y + 38,
          SIZE.title,
          NEUTRAL.text,
          { w: w - 32 },
        );
        return 92;
      }
      case "progress": {
        const value = Math.max(0, Math.min(100, c.value ?? 50));
        text(`${k}-label`, c.text ?? "", x, y, SIZE.small, NEUTRAL.body, {
          w: w - 60,
        });
        const pct = `${Math.round(value)}%`;
        text(
          `${k}-pct`,
          pct,
          x + w - textWidth(pct, SIZE.small),
          y,
          SIZE.small,
          NEUTRAL.muted,
        );
        pill(`${k}-track`, { x, y: y + 28, w, h: 8 }, NEUTRAL.track);
        pill(
          `${k}-fill`,
          { x, y: y + 28, w: Math.max(8, (w * value) / 100), h: 8 },
          A.main,
        );
        return 42;
      }
      case "toggle": {
        text(`${k}-label`, c.label ?? "", x, y + 6, SIZE.body, NEUTRAL.body, {
          w: w - 64,
        });
        const g = nextGroup();
        pill(
          `${k}-track`,
          { x: x + w - 52, y: y + 1, w: 52, h: 30 },
          c.on ? A.main : NEUTRAL.track,
          g,
        );
        disc(
          `${k}-knob`,
          x + w - (c.on ? 28 : 48),
          y + 4,
          24,
          "#ffffff",
          undefined,
          g,
        );
        return 32;
      }
      case "checkbox": {
        rect(
          `${k}-box`,
          { x, y: y + 2, w: 22, h: 22 },
          {
            fill: c.checked ? A.main : NEUTRAL.surface,
            stroke: c.checked ? A.main : NEUTRAL.subtle,
            round: 6,
          },
        );
        if (c.checked) icon(`${k}-tick`, "check", x + 4, y + 6, 14, "#ffffff");
        text(
          `${k}-label`,
          c.label ?? "",
          x + 34,
          y + 3,
          SIZE.body,
          NEUTRAL.body,
          { w: w - 34 },
        );
        return 28;
      }
      case "avatar": {
        disc(k, x, y, 48, A.soft);
        text(
          `${k}-initials`,
          initials(c.label ?? "?"),
          x + 24,
          y + 14,
          SIZE.body,
          A.ink,
          { center: true },
        );
        if (c.label)
          text(`${k}-name`, c.label, x + 62, y + 14, SIZE.body, NEUTRAL.text, {
            w: w - 62,
          });
        return 48;
      }
      case "divider": {
        hairline(k, x, y + 4, w);
        return 9;
      }
      case "row": {
        const kids = c.children ?? [];
        const each = (w - 12 * (kids.length - 1)) / kids.length;
        return Math.max(
          0,
          ...kids.map((kid, i) =>
            place(kid, x + i * (each + 12), y, each, `${k}-${i}`),
          ),
        );
      }
      case "hero": {
        const wide = w >= 700;
        const lw = wide ? (w - 48) / 2 : w;
        let cy = y + (wide ? 24 : 0);
        cy +=
          text(
            `${k}-title`,
            c.title ?? "",
            x,
            cy,
            wide ? SIZE.display : SIZE.title,
            NEUTRAL.text,
            { w: lw },
          ) + 12;
        if (c.text)
          cy +=
            text(
              `${k}-text`,
              c.text,
              x,
              cy,
              wide ? SIZE.lead : SIZE.body,
              NEUTRAL.muted,
              { w: lw },
            ) + 24;
        const bw = Math.min(
          lw / 2 - 6,
          Math.max(140, textWidth(c.label ?? "", SIZE.body) + 56),
        );
        if (c.label)
          place(
            { type: "button", label: c.label, variant: "primary" },
            x,
            cy,
            bw,
            `${k}-cta`,
          );
        if (c.right)
          place(
            { type: "button", label: c.right, variant: "outline" },
            x + bw + 12,
            cy,
            Math.min(
              lw / 2 - 6,
              Math.max(140, textWidth(c.right, SIZE.body) + 56),
            ),
            `${k}-cta2`,
          );
        cy += c.label || c.right ? 52 : 0;
        if (wide) {
          const h = Math.max(300, cy - y);
          place(
            { type: "image", height: "large" },
            x + lw + 48,
            y + 24,
            w - lw - 48,
            `${k}-art`,
          );
          // The picture block is a fixed large height; grow the hero to match.
          return Math.max(h, IMAGE_H.large + 24 + 24);
        }
        cy += GAP;
        cy += place({ type: "image", height: "medium" }, x, cy, w, `${k}-art`);
        return cy - y;
      }
      default:
        return 0;
    }
  };

  // ── the page: flow first, then the device drawn around it ───────────

  const header =
    p.components[0]?.type === "header" ? p.components[0] : undefined;
  const navbar =
    p.components[0]?.type === "navbar" ? p.components[0] : undefined;
  const nav = p.components.find((c) => c.type === "nav");
  const footer = p.components.find((c) => c.type === "footer");
  const fab = p.components.find((c) => c.type === "fab");
  const body = p.components.filter((c) => !PINNED.has(c.type));

  const topY = top + B;
  const statusH = browser ? 0 : STATUS_H;
  const headerTop = topY + chrome + statusH + (navbar ? NAVBAR_H : 0);
  const headerBar = header && (header.left || header.right) ? 52 : 4;
  // A long title wraps onto more lines, so the header grows to fit them.
  const titleH = header
    ? Math.max(
        36,
        wrap(header.text ?? "", cw, SIZE.title).length *
          Math.ceil(SIZE.title * LINE),
      )
    : 0;
  const headerH = header ? headerBar + titleH + 12 : 0;
  const flowTop = headerTop + headerH + (navbar ? 0 : 8);

  const probe = skeleton.length;
  let cursor = flowTop;
  body.forEach((c, i) => {
    cursor += place(c, cx0, cursor, cw, `c${i}`) + GAP;
  });
  const flowBottom = cursor - GAP + 24;
  const flowEls = skeleton.splice(probe);
  const flowIds = ids.splice(ids.length - flowEls.length);

  const reserve =
    (browser ? 0 : HOME_ZONE) + (nav ? NAV_H + 16 : 0) + (footer ? FOOT_H : 0);
  const H = Math.max(MIN_HEIGHT[p.device], flowBottom - top + reserve + B);
  const sh = H - B * 2 - chrome;
  const screenTop = topY + chrome;
  const screenBottom = top + H - B;

  // Device: a dark bezel around a soft screen, or a window with a chrome bar.
  if (browser) {
    rect(
      "window",
      { x: left, y: top, w: W, h: H },
      { fill: NEUTRAL.surface, stroke: "#CBD5E1", round: 16 },
    );
    rect(
      "chrome",
      { x: left, y: top, w: W, h: CHROME_H },
      { fill: NEUTRAL.chip, round: 16 },
    );
    rect(
      "chrome-fill",
      { x: left, y: top + CHROME_H / 2, w: W, h: CHROME_H / 2 },
      { fill: NEUTRAL.chip },
    );
    hairline("chrome-rule", left, top + CHROME_H, W);
    ["#FF5F57", "#FEBC2E", "#28C840"].forEach((color, i) =>
      disc(`dot${i}`, left + 20 + i * 20, top + 16, 12, color),
    );
    const slug = (p.title ?? "")
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    rect(
      "url",
      { x: left + 110, y: top + 8, w: W - 134, h: 28 },
      { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 8 },
    );
    text(
      "url-text",
      `example.com/${slug}`,
      left + 126,
      top + 14,
      13,
      NEUTRAL.muted,
    );
  } else {
    rect(
      "device",
      { x: left, y: top, w: W, h: H },
      { fill: NEUTRAL.bezel, round: p.device === "phone" ? 52 : 32 },
    );
    rect(
      "screen",
      { x: sx, y: screenTop, w: sw, h: sh },
      { fill: NEUTRAL.screen, round: p.device === "phone" ? 42 : 20 },
    );
    // Status bar: time on the left, signal and battery on the right, a dynamic-island pill between.
    text("time", "9:41", sx + 28, screenTop + 14, 15, NEUTRAL.text);
    pill(
      "island",
      { x: sx + sw / 2 - 56, y: screenTop + 10, w: 112, h: 30 },
      NEUTRAL.bezel,
    );
    [4, 7, 10, 13].forEach((bh, i) =>
      rect(
        `sig${i}`,
        { x: sx + sw - 76 + i * 6, y: screenTop + 26 - bh, w: 4, h: bh },
        { fill: NEUTRAL.text, round: 1 },
      ),
    );
    rect(
      "batt",
      { x: sx + sw - 44, y: screenTop + 15, w: 24, h: 12 },
      { stroke: NEUTRAL.text, round: 3 },
    );
    rect(
      "batt-lvl",
      { x: sx + sw - 42, y: screenTop + 17, w: 17, h: 8 },
      { fill: NEUTRAL.text, round: 2 },
    );
    rect(
      "batt-cap",
      { x: sx + sw - 19, y: screenTop + 19, w: 2, h: 4 },
      { fill: NEUTRAL.text },
    );
  }

  if (navbar) {
    const y = topY + chrome;
    const ctaW = navbar.label
      ? Math.max(128, textWidth(navbar.label, SIZE.body) + 48)
      : 0;
    rect("navbar", { x: sx, y, w: sw, h: NAVBAR_H }, { fill: NEUTRAL.surface });
    hairline("navbar-rule", sx, y + NAVBAR_H, sw);
    rect(
      "logo-mark",
      { x: cx0, y: y + 20, w: 28, h: 28 },
      { fill: A.main, round: 8 },
    );
    text(
      "logo",
      navbar.text ?? "Logo",
      cx0 + 38,
      y + 20,
      SIZE.heading - 2,
      NEUTRAL.text,
    );
    if (navbar.label) {
      const g = nextGroup();
      const ctaX = sx + sw - pad - ctaW;
      pill("navbar-cta", { x: ctaX, y: y + 14, w: ctaW, h: 40 }, A.main, g);
      text(
        "navbar-cta-label",
        navbar.label,
        ctaX + ctaW / 2,
        y + 14 + 11,
        SIZE.small + 1,
        "#ffffff",
        { center: true, group: g },
      );
    }
    let lx = sx + sw - pad - ctaW - 40;
    [...(navbar.items ?? [])].reverse().forEach((link, i) => {
      const lw = textWidth(link, SIZE.body);
      lx -= lw;
      text(`navbar-link${i}`, link, lx, y + 24, SIZE.body, NEUTRAL.body);
      lx -= 32;
    });
  }

  if (header) {
    const y = headerTop;
    if (header.left) {
      disc("header-btn", cx0, y + 4, 40, NEUTRAL.surface, NEUTRAL.border);
      icon("header-icon", header.left, cx0 + 10, y + 14, 20, NEUTRAL.text);
    }
    if (header.right)
      text(
        "header-action",
        header.right,
        cx0 + cw - textWidth(header.right, SIZE.body),
        y + 14,
        SIZE.body,
        A.main,
      );
    text(
      "header-title",
      header.text ?? "",
      cx0,
      y + headerBar,
      SIZE.title,
      NEUTRAL.text,
      { w: cw },
    );
  }

  skeleton.push(...flowEls);
  ids.push(...flowIds);

  if (footer) {
    const y = screenBottom - FOOT_H - (browser ? 0 : HOME_ZONE);
    rect("footer", { x: sx, y, w: sw, h: FOOT_H }, { fill: NEUTRAL.chip });
    hairline("footer-rule", sx, y, sw);
    text(
      "footer-text",
      footer.text ?? "",
      cx0,
      y + 26,
      SIZE.small,
      NEUTRAL.muted,
    );
    let fx = sx + sw - pad;
    [...(footer.items ?? [])].reverse().forEach((link, i) => {
      fx -= textWidth(link, SIZE.small);
      text(`footer-link${i}`, link, fx, y + 26, SIZE.small, NEUTRAL.body);
      fx -= 24;
    });
  }

  let navTop = screenBottom - HOME_ZONE;
  if (nav) {
    const items = nav.items ?? [];
    const barW = sw - pad * 2;
    navTop = screenBottom - HOME_ZONE - 8 - NAV_H;
    rect(
      "nav",
      { x: cx0, y: navTop, w: barW, h: NAV_H },
      { fill: NEUTRAL.surface, stroke: NEUTRAL.border, round: 20 },
    );
    const each = barW / items.length;
    items.forEach((item, i) => {
      const on = i === nav.active;
      const color = on ? A.main : NEUTRAL.muted;
      const ix = cx0 + i * each;
      if (on)
        rect(
          `nav-${i}-on`,
          { x: ix + 4, y: navTop + 6, w: each - 8, h: 52 },
          { fill: A.soft, round: 14 },
        );
      icon(
        `nav-${i}-icon`,
        pickIcon(nav.icons?.[i], item),
        ix + each / 2 - 11,
        navTop + 12,
        22,
        color,
      );
      text(`nav-${i}`, item, ix + each / 2, navTop + 38, 11, color, {
        center: true,
      });
    });
  }

  if (fab) {
    const g = nextGroup();
    const fy = (nav ? navTop : screenBottom - HOME_ZONE) - 16 - 56;
    disc("fab", sx + sw - pad - 56, fy, 56, A.main, undefined, g);
    icon(
      "fab-icon",
      pickIcon(fab.icon, "plus") === "grid"
        ? "plus"
        : pickIcon(fab.icon, "plus"),
      sx + sw - pad - 56 + 16,
      fy + 16,
      24,
      "#ffffff",
      g,
    );
  }

  if (!browser)
    pill(
      "home-indicator",
      { x: sx + sw / 2 - 65, y: screenBottom - 14, w: 130, h: 5 },
      NEUTRAL.bezel,
    );

  const size = { w: W, h: H };
  if (p.title) {
    skeleton.push(
      ...frameAround({
        name: p.title,
        children: [...ids],
        origin: p.origin,
        size,
        tag,
        newId,
      }),
    );
  }
  return { skeleton, size, files: [...files.values()] };
}
