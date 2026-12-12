import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";

const BOX = { width: 170, height: 64 } as const;
const STICKY = { width: 150, height: 110 } as const;
const STICKY_STYLE = {
  backgroundColor: "#ffec99",
  fillStyle: "solid",
  roughness: 0,
  customData: { kind: "sticky" },
} as const;

const POSITIONS = new Map<string, { x: number; y: number }>();

const box = (id: string, text: string, x: number, y: number): ExcalidrawElementSkeleton => {
  POSITIONS.set(id, { x, y });
  return { type: "rectangle", id, x, y, ...BOX, label: { text } };
};

/** A straight arrow between two boxes' facing edges. Binding keeps it attached when they move; the geometry is set here because conversion doesn't place it. */
const arrow = (from: string, to: string): ExcalidrawElementSkeleton => {
  const a = POSITIONS.get(from)!;
  const b = POSITIONS.get(to)!;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const start = horizontal
    ? { x: dx >= 0 ? a.x + BOX.width : a.x, y: a.y + BOX.height / 2 }
    : { x: a.x + BOX.width / 2, y: dy >= 0 ? a.y + BOX.height : a.y };
  const end = horizontal
    ? { x: dx >= 0 ? b.x : b.x + BOX.width, y: b.y + BOX.height / 2 }
    : { x: b.x + BOX.width / 2, y: dy >= 0 ? b.y : b.y + BOX.height };
  return {
    type: "arrow",
    x: start.x,
    y: start.y,
    width: end.x - start.x,
    height: end.y - start.y,
    start: { id: from },
    end: { id: to },
  };
};

const sticky = (id: string, text: string, x: number, y: number): ExcalidrawElementSkeleton => ({
  type: "rectangle",
  id,
  x,
  y,
  ...STICKY,
  ...STICKY_STYLE,
  label: { text },
});

const heading = (id: string, text: string, x: number, y: number): ExcalidrawElementSkeleton => ({
  type: "text",
  id,
  x,
  y,
  text,
  fontSize: 22,
});

/** First-visit board: a small service architecture and a sticky-note retro, each in its own frame. */
export const DEMO_BOARD: ExcalidrawElementSkeleton[] = [
  box("web", "Web App", 0, 120),
  box("gateway", "API Gateway", 260, 120),
  box("auth", "Auth Service", 520, 0),
  box("orders", "Orders Service", 520, 120),
  box("payments", "Payments Service", 520, 240),
  box("orders-db", "Orders DB", 780, 120),
  box("payments-db", "Payments DB", 780, 240),
  box("cache", "Cache", 260, 260),
  arrow("web", "gateway"),
  arrow("gateway", "auth"),
  arrow("gateway", "orders"),
  arrow("gateway", "payments"),
  arrow("orders", "orders-db"),
  arrow("payments", "payments-db"),
  arrow("gateway", "cache"),
  {
    type: "frame",
    name: "Checkout service",
    x: -30,
    y: -50,
    width: 1010,
    height: 420,
    children: [
      "web",
      "gateway",
      "auth",
      "orders",
      "payments",
      "orders-db",
      "payments-db",
      "cache",
    ],
  },

  heading("col-well", "Went well", 20, 520),
  heading("col-improve", "To improve", 220, 520),
  heading("col-actions", "Actions", 420, 520),
  sticky("s1", "Fast deploys", 20, 570),
  sticky("s2", "Clear ownership", 20, 700),
  sticky("s3", "Flaky payment tests", 220, 570),
  sticky("s4", "Slow code review", 220, 700),
  sticky("s5", "Add retry to payments", 420, 570),
  sticky("s6", "Review rota", 420, 700),
  {
    type: "frame",
    name: "Sprint retro",
    x: -10,
    y: 460,
    width: 610,
    height: 370,
    children: [
      "col-well",
      "col-improve",
      "col-actions",
      "s1",
      "s2",
      "s3",
      "s4",
      "s5",
      "s6",
    ],
  },
];
