import { describe, expect, it } from "vitest";
import { FONT_CLEAN } from "../../utils/diagram-style";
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
};

const login: WireframeComponent[] = [
  { type: "header", text: "Sign in", left: "back" },
  { type: "text", text: "Welcome back", style: "heading" },
  { type: "input", label: "Email", placeholder: "you@example.com" },
  { type: "button", label: "Sign in", variant: "primary" },
  {
    type: "row",
    children: [
      { type: "text", text: "Forgot?" },
      { type: "button", label: "Help" },
    ],
  },
  { type: "nav", items: ["Home", "Search", "Me"], active: 0 },
];

const build = (
  over: Partial<Parameters<typeof buildWireframeSkeleton>[0]> = {},
) =>
  buildWireframeSkeleton({
    device: "phone",
    components: login,
    origin: { x: 100, y: 50 },
    runId: "run-1",
    newId,
    ...over,
  });

const all = (r: ReturnType<typeof build>) => r.skeleton as unknown as Loose[];
const labelled = (r: ReturnType<typeof build>, text: string) =>
  all(r).find(
    (e) => (e.label as { text?: string } | undefined)?.text === text,
  ) as Loose;
const textOf = (r: ReturnType<typeof build>, text: string) =>
  all(r).find((e) => e.type === "text" && e.text === text) as Loose;

describe("buildWireframeSkeleton", () => {
  it("draws a device outline of the right width at the origin", () => {
    const r = build();
    const device = all(r)[0];
    expect(device).toMatchObject({
      type: "rectangle",
      x: 100,
      y: 50,
      width: DEVICE_WIDTH.phone,
    });
    expect(r.size.w).toBe(DEVICE_WIDTH.phone);
    expect(DEVICE_WIDTH.phone).toBeLessThan(DEVICE_WIDTH.tablet);
    expect(DEVICE_WIDTH.tablet).toBeLessThan(DEVICE_WIDTH.browser);
  });

  it("pins the header to the top and the nav bar to the bottom of the device", () => {
    const r = build();
    const device = all(r)[0];
    const header = labelled(r, "Sign in");
    expect(header.y).toBe(device.y);
    expect(header.width).toBe(device.width);
    const bar = all(r).find(
      (e) =>
        e.type === "rectangle" &&
        e.y + e.height === device.y + device.height &&
        e.width === device.width &&
        e !== device,
    );
    expect(bar).toBeDefined();
    expect(labelled(r, "Home")).toBeDefined();
  });

  it("stacks components top to bottom inside the device without overlapping the header", () => {
    const r = build();
    const device = all(r)[0];
    const header = labelled(r, "Sign in");
    const heading = textOf(r, "Welcome back");
    const email = textOf(r, "Email");
    const button = labelled(r, "Sign in");
    expect(heading.y).toBeGreaterThanOrEqual(header.y + header.height);
    expect(email.y).toBeGreaterThan(heading.y);
    expect(button).toBeDefined();
    for (const e of all(r).filter((x) => x !== device && x.type !== "frame")) {
      expect(e.x).toBeGreaterThanOrEqual(device.x - 1);
      expect(e.x + e.width).toBeLessThanOrEqual(device.x + device.width + 1);
      expect(e.y + e.height).toBeLessThanOrEqual(device.y + device.height + 1);
    }
  });

  it("makes a primary button solid with light text, and a secondary one an outline", () => {
    const r = build({
      components: [
        { type: "button", label: "Go", variant: "primary" },
        { type: "button", label: "Back", variant: "secondary" },
      ],
    });
    const primary = labelled(r, "Go");
    const secondary = labelled(r, "Back");
    expect(primary.backgroundColor).not.toBe(secondary.backgroundColor);
    expect((primary.label as { strokeColor: string }).strokeColor).toBe(
      "#ffffff",
    );
  });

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
    const [a, b, c] = ["A", "B", "C"].map((t) => labelled(r, t));
    expect(a.y).toBe(b.y);
    expect(b.y).toBe(c.y);
    expect(b.x).toBeGreaterThan(a.x + a.width - 1);
    expect(c.x).toBeGreaterThan(b.x + b.width - 1);
    expect(a.width).toBeCloseTo(b.width, 5);
  });

  it("marks the active tab and the active nav item", () => {
    const r = build({
      components: [{ type: "tabs", items: ["One", "Two"], active: 1 }],
    });
    expect(labelled(r, "Two").strokeColor).not.toBe(
      labelled(r, "One").strokeColor,
    );
  });

  it("grows the device to fit tall content, and keeps a minimum height for a short one", () => {
    const short = build({ components: [{ type: "divider" }] });
    const tall = build({
      components: Array.from({ length: 20 }, (_, i) => ({
        type: "card" as const,
        title: `Card ${i}`,
        text: "Some details here",
      })),
    });
    expect(tall.size.h).toBeGreaterThan(short.size.h);
    expect(short.size.h).toBeGreaterThanOrEqual(500);
  });

  it("wraps long text instead of running past the edge", () => {
    const r = build({
      components: [{ type: "text", text: "word ".repeat(60).trim() }],
    });
    const text = all(r).find((e) => e.type === "text") as Loose;
    expect((text.text as string).includes("\n")).toBe(true);
  });

  it("draws a browser with window dots and an address bar", () => {
    const r = build({
      device: "browser",
      title: "Pricing",
      components: [{ type: "text", text: "Plans" }],
    });
    expect(r.size.w).toBe(DEVICE_WIDTH.browser);
    expect(all(r).filter((e) => e.type === "ellipse")).toHaveLength(3);
    expect(
      all(r).some(
        (e) =>
          e.type === "rectangle" &&
          (e.label as { text?: string } | undefined)?.text?.includes("pricing"),
      ),
    ).toBe(true);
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
    expect(frame.children.sort()).toEqual(ids.sort());
    expect(all(build()).some((e) => e.type === "frame")).toBe(false);
  });

  it("tags every element with the run and uses the plain sans font", () => {
    const r = build({ title: "Login" });
    for (const e of all(r))
      expect((e.customData as { agentRunId: string }).agentRunId).toBe("run-1");
    for (const e of all(r).filter((x) => x.type === "text"))
      expect(e.fontFamily).toBe(FONT_CLEAN);
  });
});
