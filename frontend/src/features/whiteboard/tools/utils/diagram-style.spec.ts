import { describe, expect, it } from "vitest";
import { PALETTE, edgeStyle, nodeStyle } from "./diagram-style";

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

  it("supports dashed and dotted lines and UML-style arrowheads", () => {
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
      strokeStyle: "dotted",
      startArrowhead: "diamond",
      endArrowhead: null,
    });
  });

  it("refuses an unknown line style or arrowhead", () => {
    expect(() => edgeStyle({ style: "wavy" })).toThrowError(/line style/);
    expect(() => edgeStyle({ arrowhead: "star" })).toThrowError(/arrowhead/);
  });
});
