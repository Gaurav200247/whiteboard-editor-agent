import { describe, expect, it } from "vitest";
import { EDGE_INK, PALETTE, TYPE, edgeStyle, nodeStyle } from "./diagram-style";

/** WCAG relative luminance and contrast ratio for two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("text colours", () => {
  it("gives every colour a text ink that is easy to read on its fill", () => {
    for (const [name, c] of Object.entries(PALETTE)) {
      expect(contrast(c.ink, c.fill), name).toBeGreaterThanOrEqual(7);
    }
  });

  it("keeps edge labels readable on a white board", () => {
    expect(contrast(EDGE_INK, "#ffffff")).toBeGreaterThanOrEqual(7);
  });

  it("hands the ink of a node's colour to the node", () => {
    expect(nodeStyle({ kind: "start" }).ink).toBe(PALETTE.green.ink);
    expect(nodeStyle({ color: "violet" }).ink).toBe(PALETTE.violet.ink);
  });
});

describe("type scale", () => {
  it("steps down from title to label to small, in whole sizes", () => {
    expect(TYPE.title).toBeGreaterThan(TYPE.label);
    expect(TYPE.label).toBeGreaterThan(TYPE.small);
    for (const size of Object.values(TYPE))
      expect(Number.isInteger(size)).toBe(true);
  });
});

describe("nodeStyle", () => {
  it("gives each kind of node its own shape and colour", () => {
    expect(nodeStyle({ kind: "start" })).toMatchObject({
      shape: "ellipse",
      fill: PALETTE.green.fill,
      stroke: PALETTE.green.stroke,
    });
    expect(nodeStyle({ kind: "end" })).toMatchObject({
      shape: "ellipse",
      fill: PALETTE.red.fill,
    });
    expect(nodeStyle({ kind: "decision" })).toMatchObject({
      shape: "diamond",
      fill: PALETTE.yellow.fill,
    });
    expect(nodeStyle({ kind: "data" })).toMatchObject({
      shape: "rectangle",
      fill: PALETTE.teal.fill,
    });
    expect(nodeStyle({ kind: "external" })).toMatchObject({
      fill: PALETTE.gray.fill,
    });
  });

  it("defaults to a blue process box, and picks a sensible kind from a bare shape", () => {
    expect(nodeStyle({})).toMatchObject({
      shape: "rectangle",
      fill: PALETTE.blue.fill,
    });
    expect(nodeStyle({ shape: "diamond" })).toMatchObject({
      shape: "diamond",
      fill: PALETTE.yellow.fill,
    });
    expect(nodeStyle({ shape: "sticky" })).toMatchObject({
      shape: "sticky",
      fill: PALETTE.yellow.fill,
    });
  });

  it("lets an explicit colour or shape override the kind", () => {
    expect(nodeStyle({ kind: "process", color: "red" })).toMatchObject({
      shape: "rectangle",
      fill: PALETTE.red.fill,
      stroke: PALETTE.red.stroke,
    });
    expect(nodeStyle({ kind: "process", shape: "ellipse" }).shape).toBe(
      "ellipse",
    );
  });

  it("left-aligns the text of a class box", () => {
    expect(nodeStyle({ kind: "class" }).align).toBe("left");
    expect(nodeStyle({ kind: "process" }).align).toBe("center");
  });

  it("refuses an unknown colour or kind and says what is available", () => {
    expect(() => nodeStyle({ color: "chartreuse" })).toThrowError(
      /not a colour.*blue/s,
    );
    expect(() => nodeStyle({ kind: "blob" })).toThrowError(
      /not a kind of node.*decision/s,
    );
  });
});

describe("edgeStyle", () => {
  it("draws a solid line with a normal arrowhead by default", () => {
    expect(edgeStyle({})).toEqual({
      strokeStyle: "solid",
      startArrowhead: null,
      endArrowhead: "arrow",
    });
  });

  it("supports dashed lines and UML-style arrowheads, and draws a dotted request as dashed", () => {
    expect(
      edgeStyle({ style: "dashed", arrowhead: "triangle_outline" }),
    ).toEqual({
      strokeStyle: "dashed",
      startArrowhead: null,
      endArrowhead: "triangle_outline",
    });
    expect(
      edgeStyle({
        style: "dotted",
        startArrowhead: "diamond",
        arrowhead: "none",
      }),
    ).toEqual({
      strokeStyle: "dashed",
      startArrowhead: "diamond",
      endArrowhead: null,
    });
  });

  it("refuses an unknown line style or arrowhead", () => {
    expect(() => edgeStyle({ style: "wavy" })).toThrowError(/line style/);
    expect(() => edgeStyle({ arrowhead: "star" })).toThrowError(/arrowhead/);
  });
});
