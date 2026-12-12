import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

type Partial_ = Record<string, unknown> & { id: string; type: string };

/** A minimal element for tests: only the fields the tools read, cast to the real type. */
export function el(p: Partial_): ExcalidrawElement {
  return {
    x: 0,
    y: 0,
    width: 100,
    height: 60,
    isDeleted: false,
    version: 1,
    versionNonce: 1,
    seed: 1,
    strokeColor: "#1e1e1e",
    backgroundColor: "transparent",
    frameId: null,
    boundElements: null,
    customData: undefined,
    ...p,
  } as unknown as ExcalidrawElement;
}

/** A shape with a label: the container plus its bound text element, as Excalidraw stores them. */
export function labelled(
  id: string,
  label: string,
  extra: Record<string, unknown> = {},
): ExcalidrawElement[] {
  const textId = `${id}-text`;
  return [
    el({
      id,
      type: "rectangle",
      boundElements: [{ id: textId, type: "text" }],
      ...extra,
    }),
    el({
      id: textId,
      type: "text",
      containerId: id,
      text: label,
      originalText: label,
    }),
  ];
}

/**
 * A small checkout architecture:
 * frame "Checkout service" holding API (api1) and Auth Service (auth), an arrow api1 → auth labelled "calls",
 * a second box also labelled API (api2) outside the frame, and a deleted box.
 */
export function checkoutScene(): ExcalidrawElement[] {
  return [
    el({
      id: "f1",
      type: "frame",
      name: "Checkout service",
      x: -20,
      y: -20,
      width: 500,
      height: 200,
    }),
    ...labelled("api1", "API", { frameId: "f1", x: 0, y: 0 }),
    ...labelled("auth", "Auth Service", {
      frameId: "f1",
      x: 300,
      y: 0,
      backgroundColor: "#2f9e44",
    }),
    el({
      id: "arrow1",
      type: "arrow",
      x: 100,
      y: 30,
      width: 200,
      height: 0,
      frameId: "f1",
      boundElements: [{ id: "arrow1-text", type: "text" }],
      startBinding: { elementId: "api1", focus: 0, gap: 4 },
      endBinding: { elementId: "auth", focus: 0, gap: 4 },
    }),
    el({
      id: "arrow1-text",
      type: "text",
      containerId: "arrow1",
      text: "calls",
      originalText: "calls",
    }),
    ...labelled("api2", "API", { x: 0, y: 400 }),
    el({ id: "gone", type: "rectangle", isDeleted: true, x: 800, y: 0 }),
  ];
}

/** An arrow between two shapes, with its optional label, as Excalidraw stores them. */
export function link(
  id: string,
  from: string,
  to: string,
  label?: string,
  extra: Record<string, unknown> = {},
): ExcalidrawElement[] {
  const textId = `${id}-text`;
  const arrow = el({
    id,
    type: "arrow",
    startBinding: { elementId: from, focus: 0, gap: 4 },
    endBinding: { elementId: to, focus: 0, gap: 4 },
    boundElements: label ? [{ id: textId, type: "text" }] : null,
    ...extra,
  });
  return label
    ? [
        arrow,
        el({
          id: textId,
          type: "text",
          containerId: id,
          text: label,
          originalText: label,
        }),
      ]
    : [arrow];
}

/** The demo board: a checkout architecture (8 boxes, 7 arrows) and a sticky-note retro (6 stickies), each in a frame. */
export function checkoutBoard(): ExcalidrawElement[] {
  const inCheckout = { frameId: "f-checkout" };
  const inRetro = { frameId: "f-retro" };
  const sticky = (id: string, label: string) =>
    labelled(id, label, {
      ...inRetro,
      backgroundColor: "#ffec99",
      customData: { kind: "sticky" },
    });
  return [
    el({ id: "f-checkout", type: "frame", name: "Checkout service" }),
    el({ id: "f-retro", type: "frame", name: "Sprint retro" }),
    ...labelled("web", "Web App", inCheckout),
    ...labelled("gw", "API Gateway", inCheckout),
    ...labelled("auth", "Auth Service", inCheckout),
    ...labelled("orders", "Orders Service", inCheckout),
    ...labelled("pay", "Payments Service", inCheckout),
    ...labelled("odb", "Orders DB", inCheckout),
    ...labelled("pdb", "Payments DB", inCheckout),
    ...labelled("cache", "Cache", inCheckout),
    ...link("a1", "web", "gw"),
    ...link("a2", "gw", "auth"),
    ...link("a3", "gw", "orders"),
    ...link("a4", "gw", "pay"),
    ...link("a5", "orders", "odb"),
    ...link("a6", "pay", "pdb"),
    ...link("a7", "gw", "cache", "reads"),
    ...sticky("s1", "Fast deploys"),
    ...sticky("s2", "Clear ownership"),
    ...sticky("s3", "Flaky payment tests"),
    ...sticky("s4", "Slow code review"),
    ...sticky("s5", "Add retry to payments"),
    ...sticky("s6", "Review rota"),
  ];
}
