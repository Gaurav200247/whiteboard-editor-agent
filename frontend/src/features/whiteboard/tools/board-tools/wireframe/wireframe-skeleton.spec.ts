import { describe, expect, it } from "vitest";
import { FONT_CLEAN } from "../../utils/diagram-style";
import { ACCENTS, ACCENT_NAMES, NEUTRAL } from "./wireframe-theme";
import {
  DEVICE_WIDTH,
  buildWireframeSkeleton,
  type WireframeComponent,
} from "./wireframe-skeleton";

let n = 0;
const newId = (name: string) => `w-${name}-${++n}`;
type Loose = Record<string, unknown> & {
  id: string;
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  fontSize?: number;
  textAlign?: string;
  backgroundColor?: string;
  strokeColor?: string;
};

const login: WireframeComponent[] = [
  { type: "header", text: "Welcome back", left: "back" },
  { type: "input", label: "Email", placeholder: "you@example.com" },
  { type: "button", label: "Sign in", variant: "primary" },
  {
    type: "row",
    children: [
      { type: "text", text: "Forgot?" },
      { type: "button", label: "Help", variant: "secondary" },
    ],
  },
  { type: "nav", items: ["Home", "Search", "Profile"], active: 0 },
];

type Build = ReturnType<typeof buildWireframeSkeleton>;
const build = (
  over: Partial<Parameters<typeof buildWireframeSkeleton>[0]> = {},
): Build =>
  buildWireframeSkeleton({
    device: "phone",
    components: login,
    origin: { x: 100, y: 50 },
    runId: "run-1",
    newId,
    ...over,
  });

const all = (r: Build) => r.skeleton as unknown as Loose[];
const text = (r: Build, t: string) =>
  all(r).find((e) => e.type === "text" && e.text === t) as Loose;
const fills = (r: Build, color: string) =>
  all(r).filter((e) => e.type !== "text" && e.backgroundColor === color);
const device = (r: Build) => all(r)[0];
/** A centred text is anchored by its middle in the skeleton; a left-aligned one by its left edge. */
const bounds = (e: Loose) => {
  const left =
    e.type === "text" && e.textAlign === "center" ? e.x - e.width / 2 : e.x;
  return { left, right: left + e.width };
};

describe("theme", () => {
  it("keeps white text readable on every accent, and each accent's ink readable on its tint", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const contrast = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi + 0.05) / (lo + 0.05);
    };
    for (const name of ACCENT_NAMES) {
      expect(
        contrast("#ffffff", ACCENTS[name].main),
        name,
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrast(ACCENTS[name].ink, ACCENTS[name].tint),
        name,
      ).toBeGreaterThanOrEqual(7);
      expect(
        contrast(ACCENTS[name].ink, ACCENTS[name].soft),
        name,
      ).toBeGreaterThanOrEqual(7);
    }
    expect(contrast(NEUTRAL.muted, NEUTRAL.surface)).toBeGreaterThanOrEqual(
      4.5,
    );
  });
});

describe("phone chrome", () => {
  it("draws a dark rounded bezel at the origin with the screen inset inside it", () => {
    const r = build();
    const [bezel, screen] = all(r);
    expect(bezel).toMatchObject({
      type: "rectangle",
      x: 100,
      y: 50,
      width: DEVICE_WIDTH.phone,
      backgroundColor: NEUTRAL.bezel,
    });
    expect(screen.x).toBeGreaterThan(bezel.x);
    expect(screen.x + screen.width).toBeLessThan(bezel.x + bezel.width);
    expect(screen.backgroundColor).toBe(NEUTRAL.screen);
    expect(r.size.w).toBe(DEVICE_WIDTH.phone);
    expect(DEVICE_WIDTH.phone).toBeLessThan(DEVICE_WIDTH.tablet);
    expect(DEVICE_WIDTH.tablet).toBeLessThan(DEVICE_WIDTH.browser);
  });

  it("adds a status bar with the time, and a home indicator centred at the foot", () => {
    const r = build();
    expect(text(r, "9:41")).toBeDefined();
    const s = all(r)[1];
    const indicator = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.height <= 6 &&
        e.width >= 100 &&
        e.y > s.y + s.height - 30,
    ) as Loose;
    expect(indicator).toBeDefined();
    expect(
      Math.abs(indicator.x + indicator.width / 2 - (s.x + s.width / 2)),
    ).toBeLessThan(2);
  });

  it("has a tall, modern aspect: much taller than wide", () => {
    expect(build().size.h).toBeGreaterThanOrEqual(DEVICE_WIDTH.phone * 2);
  });
});

describe("header", () => {
  it("shows a large title at the left with no grey bar behind it", () => {
    const r = build();
    const title = text(r, "Welcome back");
    expect(title.fontSize).toBeGreaterThanOrEqual(26);
    const s = all(r)[1];
    expect(title.x).toBeLessThan(s.x + 40);
    expect(
      all(r).some(
        (e) => e.type === "rectangle" && e.backgroundColor === "#f1f3f5",
      ),
    ).toBe(false);
  });

  it("puts a round back button with an icon above it, and hands the icon file back", () => {
    const r = build();
    expect(all(r).some((e) => e.type === "image")).toBe(true);
    expect(r.files.length).toBeGreaterThan(0);
    expect(r.files.every((f) => f.mimeType === "image/svg+xml")).toBe(true);
  });
});

describe("a long header title", () => {
  it("wraps, and the next component starts below the last line instead of under the title", () => {
    const r = build({
      components: [
        { type: "header", text: "Welcome to the Meditation App for Everyone" },
        { type: "button", label: "Next", variant: "primary" },
      ],
    });
    const title = all(r).find(
      (e) => e.type === "text" && (e.text as string).startsWith("Welcome"),
    ) as Loose;
    expect((title.text as string).split("\n").length).toBeGreaterThan(1);
    const buttonTop = Math.min(
      ...fills(r, ACCENTS.indigo.main).map((e) => e.y),
    );
    expect(buttonTop).toBeGreaterThan(title.y + title.height);
  });
});

describe("nav bar", () => {
  it("floats as a rounded bar inside the screen, above the home indicator", () => {
    const r = build();
    const s = all(r)[1];
    const bar = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.backgroundColor === NEUTRAL.surface &&
        e.height >= 56 &&
        e.height <= 72 &&
        e.width > s.width * 0.6,
    ) as Loose;
    expect(bar).toBeDefined();
    expect(bar.width).toBeLessThan(s.width);
    expect(bar.y + bar.height).toBeLessThan(s.y + s.height - 8);
  });

  it("labels each item with an icon, and highlights the active one in the accent", () => {
    const r = build();
    expect(text(r, "Home").strokeColor).toBe(ACCENTS.indigo.main);
    expect(text(r, "Search").strokeColor).toBe(NEUTRAL.muted);
    expect(r.files.length).toBeGreaterThanOrEqual(3);
  });
});

describe("buttons", () => {
  const btn = (
    variant: "primary" | "secondary" | "outline",
    accent?: keyof typeof ACCENTS,
  ) =>
    build({ accent, components: [{ type: "button", label: "Go", variant }] });

  it("draws a primary button as a solid accent pill with white text", () => {
    const r = btn("primary");
    expect(fills(r, ACCENTS.indigo.main).length).toBeGreaterThanOrEqual(3);
    expect(text(r, "Go").strokeColor).toBe("#ffffff");
  });

  it("draws a secondary button in the soft tint with accent ink, and an outline button on white", () => {
    const sec = btn("secondary");
    expect(fills(sec, ACCENTS.indigo.soft).length).toBeGreaterThanOrEqual(3);
    expect(text(sec, "Go").strokeColor).toBe(ACCENTS.indigo.ink);
    expect(text(btn("outline"), "Go").strokeColor).toBe(NEUTRAL.body);
  });

  it("follows the chosen accent", () => {
    const r = btn("primary", "green");
    expect(fills(r, ACCENTS.green.main).length).toBeGreaterThanOrEqual(3);
    expect(fills(r, ACCENTS.indigo.main)).toHaveLength(0);
  });

  it("centres the label on the button", () => {
    const r = btn("primary");
    const label = text(r, "Go");
    const parts = fills(r, ACCENTS.indigo.main);
    const left = Math.min(...parts.map((e) => e.x));
    const right = Math.max(...parts.map((e) => e.x + e.width));
    expect(label.textAlign).toBe("center");
    expect(label.x).toBeCloseTo((left + right) / 2, 0);
  });
});

describe("form and list components", () => {
  it("draws an input as a label over a white rounded field with a placeholder", () => {
    const r = build({
      components: [
        { type: "input", label: "Email", placeholder: "you@example.com" },
      ],
    });
    const label = text(r, "Email");
    const field = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.backgroundColor === NEUTRAL.surface &&
        e.height === 48,
    ) as Loose;
    expect(field.y).toBeGreaterThan(label.y);
    expect(text(r, "you@example.com").strokeColor).toBe(NEUTRAL.subtle);
  });

  it("draws list rows with a round icon, a title, a detail line and a chevron", () => {
    const r = build({
      components: [
        {
          type: "list",
          items: ["Orders", "Payments"],
          icons: ["package", "payment"],
          details: ["3 active", "Visa 4242"],
        },
      ],
    });
    expect(text(r, "Orders")).toBeDefined();
    expect(text(r, "3 active").strokeColor).toBe(NEUTRAL.muted);
    expect(r.files.length).toBeGreaterThanOrEqual(3);
    expect(
      all(r).filter((e) => e.type === "image").length,
    ).toBeGreaterThanOrEqual(4);
  });

  it("draws chips in a row with the active one in the accent", () => {
    const r = build({
      components: [
        { type: "chips", items: ["All", "Open", "Done"], active: 0 },
      ],
    });
    const [a, b, c] = ["All", "Open", "Done"].map((t) => text(r, t));
    expect(a.y).toBe(b.y);
    expect(b.x).toBeGreaterThan(a.x);
    expect(c.x).toBeGreaterThan(b.x);
    expect(a.strokeColor).toBe("#ffffff");
    expect(b.strokeColor).toBe(NEUTRAL.body);
  });

  it("draws tabs as a segmented control with a white active segment", () => {
    const r = build({
      components: [{ type: "tabs", items: ["Day", "Week"], active: 1 }],
    });
    expect(text(r, "Week").strokeColor).toBe(ACCENTS.indigo.ink);
    expect(text(r, "Day").strokeColor).toBe(NEUTRAL.muted);
  });

  it("draws a toggle as a pill switch that is accent when on and grey when off", () => {
    const on = build({
      components: [{ type: "toggle", label: "Alerts", on: true }],
    });
    const off = build({
      components: [{ type: "toggle", label: "Alerts", on: false }],
    });
    expect(fills(on, ACCENTS.indigo.main).length).toBeGreaterThanOrEqual(3);
    expect(fills(off, NEUTRAL.track).length).toBeGreaterThanOrEqual(3);
  });

  it("fills a progress bar in proportion to its value", () => {
    const half = build({
      components: [{ type: "progress", text: "Storage", value: 50 }],
    });
    const full = build({
      components: [{ type: "progress", text: "Storage", value: 100 }],
    });
    const bar = (r: Build) =>
      Math.max(
        ...fills(r, ACCENTS.indigo.main)
          .filter((e) => e.type === "rectangle")
          .map((e) => e.width),
      );
    expect(bar(half)).toBeLessThan(bar(full));
    expect(bar(half)).toBeGreaterThan(0);
  });

  it("draws a stat as a big number over a small label, in a row of equal cards", () => {
    const r = build({
      components: [
        {
          type: "row",
          children: [
            { type: "stat", title: "Revenue", text: "$12.4k" },
            { type: "stat", title: "Orders", text: "320" },
          ],
        },
      ],
    });
    const a = text(r, "$12.4k");
    const b = text(r, "320");
    expect(a.fontSize).toBeGreaterThanOrEqual(26);
    expect(a.y).toBe(b.y);
    expect(b.x).toBeGreaterThan(a.x);
  });

  it("gives a card a round icon, a title and wrapped text", () => {
    const r = build({
      components: [
        {
          type: "card",
          title: "Fast",
          text: "Ships within two days " + "word ".repeat(20),
          icon: "bolt",
        },
      ],
    });
    expect(text(r, "Fast")).toBeDefined();
    expect(
      all(r).some(
        (e) => e.type === "text" && (e.text as string).includes("\n"),
      ),
    ).toBe(true);
    expect(r.files.length).toBeGreaterThan(0);
  });

  it("fills an avatar with initials, with the name beside it", () => {
    const r = build({ components: [{ type: "avatar", label: "Alex Morgan" }] });
    expect(text(r, "AM")).toBeDefined();
    expect(text(r, "Alex Morgan")).toBeDefined();
  });

  it("pins a floating action button to the bottom right", () => {
    const r = build({
      components: [
        { type: "text", text: "Hi" },
        { type: "fab", icon: "plus" },
      ],
    });
    const s = all(r)[1];
    const fab = all(r).find(
      (e) => e.type === "ellipse" && e.width === 56,
    ) as Loose;
    expect(fab).toBeDefined();
    expect(fab.x + fab.width).toBeGreaterThan(s.x + s.width * 0.8);
    expect(fab.y).toBeGreaterThan(s.y + s.height * 0.6);
  });
});

describe("rows", () => {
  it("puts the children of a row side by side with equal widths", () => {
    const r = build({
      components: [
        {
          type: "row",
          children: [
            { type: "button", label: "A" },
            { type: "button", label: "B" },
            { type: "button", label: "C" },
          ],
        },
      ],
    });
    const [a, b, c] = ["A", "B", "C"].map((t) => text(r, t));
    expect(a.y).toBe(b.y);
    expect(b.x).toBeGreaterThan(a.x);
    expect(b.x - a.x).toBeCloseTo(c.x - b.x, 0);
  });
});

describe("website chrome", () => {
  const site: WireframeComponent[] = [
    {
      type: "navbar",
      text: "Acme",
      items: ["Product", "Pricing", "Docs"],
      label: "Get started",
    },
    {
      type: "hero",
      title: "Build faster",
      text: "A calmer way to ship your product.",
      label: "Start free",
      right: "See demo",
    },
    {
      type: "row",
      children: [
        { type: "card", title: "Fast", text: "Quick", icon: "bolt" },
        { type: "card", title: "Safe", text: "Secure", icon: "lock" },
        { type: "card", title: "Clear", text: "Simple", icon: "eye" },
      ],
    },
    { type: "footer", text: "© 2025 Acme", items: ["Privacy", "Terms"] },
  ];
  const web = () =>
    build({ device: "browser", title: "Home", components: site });

  it("draws a window with traffic-light dots and a rounded address bar", () => {
    const r = web();
    expect(r.size.w).toBe(DEVICE_WIDTH.browser);
    for (const color of ["#FF5F57", "#FEBC2E", "#28C840"])
      expect(fills(r, color).some((e) => e.type === "ellipse")).toBe(true);
    expect(
      all(r).some(
        (e) =>
          e.type === "text" && (e.text as string).includes("example.com/home"),
      ),
    ).toBe(true);
  });

  it("puts a navbar at the top with the logo at the left, links in between and a call to action at the right", () => {
    const r = web();
    const logo = text(r, "Acme");
    const link = text(r, "Pricing");
    const cta = text(r, "Get started");
    expect(logo.x).toBeLessThan(link.x);
    expect(link.x).toBeLessThan(cta.x);
    expect(Math.abs(logo.y - cta.y)).toBeLessThan(20);
  });

  it("lays a hero out in two columns on a wide screen: text at the left, a picture block at the right", () => {
    const r = web();
    const title = text(r, "Build faster");
    const image = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.backgroundColor === ACCENTS.indigo.tint &&
        e.width > 300 &&
        e.height > 200,
    ) as Loose;
    expect(image).toBeDefined();
    expect(image.x).toBeGreaterThan(title.x + 200);
    expect(title.fontSize).toBeGreaterThanOrEqual(36);
    expect(text(r, "Start free")).toBeDefined();
    expect(text(r, "See demo")).toBeDefined();
  });

  it("pins a footer to the bottom of the window", () => {
    const r = web();
    const foot = text(r, "© 2025 Acme");
    const win = all(r)[0];
    expect(foot.y).toBeGreaterThan(win.y + win.height - 120);
    expect(text(r, "Privacy").x).toBeGreaterThan(foot.x);
  });

  it("stacks a hero on a phone: text first, then the picture block", () => {
    const r = build({
      components: [
        { type: "hero", title: "Build faster", text: "Calm.", label: "Start" },
      ],
    });
    const title = text(r, "Build faster");
    const image = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.backgroundColor === ACCENTS.indigo.tint &&
        e.height > 120,
    ) as Loose;
    expect(image.y).toBeGreaterThan(title.y);
  });
});

describe("whole screens", () => {
  it("grows for tall content and keeps a minimum height for short content", () => {
    const short = build({ components: [{ type: "divider" }] });
    const tall = build({
      components: Array.from({ length: 14 }, (_, i) => ({
        type: "card" as const,
        title: `Card ${i}`,
        text: "Some details here",
      })),
    });
    expect(tall.size.h).toBeGreaterThan(short.size.h);
    expect(short.size.h).toBeGreaterThanOrEqual(700);
  });

  it("wraps long text instead of running past the edge", () => {
    const r = build({
      components: [{ type: "text", text: "word ".repeat(60).trim() }],
    });
    expect(
      all(r).some(
        (e) => e.type === "text" && (e.text as string).includes("\n"),
      ),
    ).toBe(true);
  });

  it("keeps everything inside the device, on phone, tablet and browser", () => {
    for (const d of ["phone", "tablet", "browser"] as const) {
      const r = build({
        device: d,
        components:
          d === "browser"
            ? [
                { type: "navbar", text: "A", items: ["B"], label: "C" },
                { type: "hero", title: "T", text: "x", label: "Go" },
              ]
            : login,
      });
      const dev = device(r);
      for (const e of all(r).slice(1)) {
        const { left, right } = bounds(e);
        expect(left, `${d} ${e.type}`).toBeGreaterThanOrEqual(dev.x - 1);
        expect(right, `${d} ${e.type}`).toBeLessThanOrEqual(
          dev.x + dev.width + 1,
        );
        expect(e.y + e.height, `${d} ${e.type}`).toBeLessThanOrEqual(
          dev.y + dev.height + 1,
        );
      }
    }
  });

  it("wraps everything in a titled frame, only when there is a title", () => {
    const framed = build({ title: "Login" });
    const frame = all(framed).find((e) => e.type === "frame") as Loose & {
      children: string[];
      name: string;
    };
    expect(frame.name).toBe("Login");
    const ids = all(framed)
      .filter((e) => e.type !== "frame")
      .map((e) => e.id);
    expect([...frame.children].sort()).toEqual([...ids].sort());
    expect(all(build()).some((e) => e.type === "frame")).toBe(false);
  });

  it("tags every element with the run, hides decoration from the agent and uses the clean font for text", () => {
    const r = build({ title: "Login" });
    for (const e of all(r))
      expect((e.customData as { agentRunId: string }).agentRunId).toBe("run-1");
    for (const e of all(r).filter((x) => x.type === "text")) {
      expect(e.fontFamily).toBe(FONT_CLEAN);
      expect((e.customData as { kind?: string }).kind).toBeUndefined();
    }
    for (const e of all(r).filter(
      (x) =>
        x.type === "rectangle" || x.type === "ellipse" || x.type === "line",
    )) {
      expect((e.customData as { kind?: string }).kind).toBe("decor");
    }
  });
});
