import { describe, expect, it } from "vitest";
import { buildSceneIndex } from "../../utils";
import { nodeSize } from "../../utils/elk-layout";
import { el, labelled } from "../../utils/fixtures";
import { buildDiagramSkeleton } from "./diagram-skeleton";
import { deleteElements } from "../editing/delete-elements.tools";
import { moveIntoFrame } from "../editing/move-into-frame.tools";

type Loose = Record<string, unknown>;

describe("nodeSize with an icon", () => {
  it("makes room for the icon above the label", () => {
    const plain = nodeSize({ label: "Database", shape: "rectangle" });
    const withIcon = nodeSize({
      label: "Database",
      shape: "rectangle",
      icon: true,
    });
    expect(withIcon.h).toBeGreaterThanOrEqual(100);
    expect(withIcon.h).toBeGreaterThan(plain.h);
    expect(withIcon.w).toBeGreaterThanOrEqual(150);
  });
});

describe("a node with an icon", () => {
  const empty = buildSceneIndex([]);
  const built = buildDiagramSkeleton({
    layout: {
      positions: {
        a: { x: 0, y: 0, w: 160, h: 110 },
        b: { x: 300, y: 0, w: 140, h: 70 },
      },
      size: { w: 440, h: 110 },
      routes: {},
    },
    nodes: [
      { id: "a", label: "Database", kind: "data", icon: "database" },
      { id: "b", label: "API" },
    ],
    edges: [],
    origin: { x: 1000, y: 500 },
    existing: empty,
    runId: "run-1",
    newId: (n) => `id-${n}`,
  });
  const sk = built.skeleton as unknown as Loose[];
  const card = sk.find((s) => s.id === "id-a") as Loose;
  const image = sk.find((s) => s.type === "image") as Loose;

  it("puts a tinted image inside the top of the card, and the label at the bottom", () => {
    expect(image).toBeDefined();
    expect(image.x as number).toBeGreaterThan(card.x as number);
    expect((image.x as number) + (image.width as number)).toBeLessThan(
      (card.x as number) + (card.width as number),
    );
    expect(image.y as number).toBeGreaterThanOrEqual(card.y as number);
    expect((image.y as number) + (image.height as number)).toBeLessThan(
      (card.y as number) + (card.height as number) * 0.75,
    );
    expect((card.label as { verticalAlign: string }).verticalAlign).toBe(
      "bottom",
    );
  });

  it("groups the image with its card so they move together, and tags both with the run", () => {
    expect((card.groupIds as string[])[0]).toBe(
      (image.groupIds as string[])[0],
    );
    expect((image.customData as { agentRunId: string }).agentRunId).toBe(
      "run-1",
    );
  });

  it("marks the image as an icon, so the agent leaves it to its card", () => {
    expect((image.customData as { kind: string }).kind).toBe("icon");
  });

  it("hands back the image file for the board to store", () => {
    expect(built.files).toHaveLength(1);
    expect(built.files[0].id).toBe(image.fileId);
    expect(built.files[0].mimeType).toBe("image/svg+xml");
  });

  it("leaves a node without an icon as a plain box with a centred label", () => {
    const plain = sk.find((s) => s.id === "id-b") as Loose;
    expect(plain.groupIds).toBeUndefined();
    expect(
      (plain.label as { verticalAlign?: string }).verticalAlign,
    ).toBeUndefined();
  });

  it("refuses an unknown icon by name", () => {
    expect(() =>
      buildDiagramSkeleton({
        layout: {
          positions: { a: { x: 0, y: 0, w: 160, h: 110 } },
          size: { w: 160, h: 110 },
          routes: {},
        },
        nodes: [{ id: "a", label: "X", icon: "unicorn" }],
        edges: [],
        origin: { x: 0, y: 0 },
        existing: empty,
        newId: (n) => n,
      }),
    ).toThrowError(/not an icon/);
  });
});

describe("icon images next to the agent's view of the board", () => {
  const scene = () => [
    ...labelled("card", "Database", {
      groupIds: ["g1"],
      x: 0,
      y: 0,
      width: 160,
      height: 110,
    }),
    el({
      id: "img",
      type: "image",
      groupIds: ["g1"],
      x: 56,
      y: 12,
      width: 44,
      height: 44,
    }),
    ...labelled("other", "Cache", { groupIds: ["g2"], x: 400, y: 0 }),
    el({
      id: "img2",
      type: "image",
      groupIds: ["g2"],
      x: 440,
      y: 12,
      width: 44,
      height: 44,
    }),
  ];
  const ctx = (elements = scene()) => ({
    elements,
    selectedIds: [] as string[],
  });
  const byId = (list: readonly unknown[], id: string) =>
    (list as Loose[]).find((e) => e.id === id) as Loose;

  it("does not list icon images as elements of their own", () => {
    const index = buildSceneIndex(scene());
    expect(index.items.map((i) => i.rawId).sort()).toEqual(["card", "other"]);
  });

  it("deletes a card's icon with it, and no other icon", () => {
    const out = deleteElements(ctx(), { ids: ["Database"] });
    expect(byId(out.elements, "img").isDeleted).toBe(true);
    expect(byId(out.elements, "img2").isDeleted).toBe(false);
  });

  it("moves a card's icon with it into a frame", () => {
    const board = [
      el({
        id: "box",
        type: "frame",
        name: "Box",
        x: 0,
        y: 0,
        width: 600,
        height: 400,
      }),
      ...labelled("far", "Far", {
        groupIds: ["g9"],
        x: 2000,
        y: 2000,
        width: 160,
        height: 110,
      }),
      el({
        id: "farimg",
        type: "image",
        groupIds: ["g9"],
        x: 2056,
        y: 2012,
        width: 44,
        height: 44,
      }),
    ];
    const out = moveIntoFrame(
      ctx(board),
      { ids: ["Far"], frame: "Box" },
      { makeFrame: () => board[0] },
    );
    const card = byId(out.elements, "far");
    const img = byId(out.elements, "farimg");
    expect(img.frameId).toBe("box");
    expect((img.x as number) - (card.x as number)).toBe(56);
    expect((img.y as number) - (card.y as number)).toBe(12);
  });
});
