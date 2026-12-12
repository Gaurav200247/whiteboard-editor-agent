import { describe, expect, it } from "vitest";
import { buildSequenceSkeleton } from "./sequence-skeleton";

let n = 0;
const newId = (name: string) => `s-${name}-${++n}`;
type Loose = Record<string, unknown> & {
  x: number;
  y: number;
  points?: number[][];
  type: string;
  id: string;
};

const build = (
  over: Partial<Parameters<typeof buildSequenceSkeleton>[0]> = {},
) =>
  buildSequenceSkeleton({
    participants: [
      { id: "u", label: "User", kind: "actor" },
      { id: "api", label: "API" },
      { id: "db", label: "Database", kind: "data" },
    ],
    messages: [
      { from: "u", to: "api", label: "login" },
      { from: "api", to: "db", label: "query user" },
      { from: "db", to: "api", label: "row", kind: "reply" },
      { from: "api", to: "api", label: "hash check", kind: "self" },
      { from: "api", to: "u", label: "token", kind: "reply" },
    ],
    origin: { x: 100, y: 50 },
    runId: "run-1",
    newId,
    ...over,
  });

const of = (type: string, list: unknown[]) =>
  (list as Loose[]).filter((e) => e.type === type);

describe("sequence label text", () => {
  it("uses ink on participant boxes and a smaller muted size on messages", () => {
    const sk = build().skeleton as unknown as Array<Record<string, unknown>>;
    const user = sk.find(
      (e) => (e.label as { text?: string } | undefined)?.text === "User",
    ) as Record<string, unknown>;
    const ulabel = user.label as { strokeColor: string; fontSize: number };
    expect(ulabel.strokeColor).not.toBe(user.strokeColor);
    expect(ulabel.fontSize).toBe(18);
    const msg = sk.find(
      (e) => (e.label as { text?: string } | undefined)?.text === "login",
    ) as Record<string, unknown>;
    expect((msg.label as { fontSize: number }).fontSize).toBe(14);
  });
});

describe("buildSequenceSkeleton", () => {
  it("lays participants out in a row, left to right, in the order given, with room between them", () => {
    const { skeleton } = build();
    const boxes = [
      ...of("rectangle", skeleton),
      ...of("ellipse", skeleton),
    ].sort((a, b) => a.x - b.x);
    expect(boxes).toHaveLength(3);
    expect(new Set(boxes.map((b) => b.y)).size).toBe(1);
    expect(boxes[0].y).toBe(50);
    expect(boxes[1].x - boxes[0].x).toBeGreaterThan(160);
  });

  it("drops a dashed lifeline from the middle of every participant", () => {
    const { skeleton } = build();
    const lines = of("line", skeleton);
    expect(lines).toHaveLength(3);
    for (const l of lines) {
      expect(l.strokeStyle).toBe("dashed");
      expect(l.points?.[1][0]).toBe(0);
      expect(l.points?.[1][1]).toBeGreaterThan(100);
    }
  });

  it("stacks the messages top to bottom in the order given", () => {
    const { skeleton } = build();
    const ys = of("arrow", skeleton).map((a) => a.y);
    expect(ys).toHaveLength(5);
    expect([...ys].sort((a, b) => a - b)).toEqual(ys);
    expect(new Set(ys).size).toBe(5);
  });

  it("points each message from its sender's lifeline to its receiver's, either way", () => {
    const { skeleton } = build();
    const [login, , , , token] = of("arrow", skeleton);
    const lifelineX = of("line", skeleton)
      .map((l) => l.x)
      .sort((a, b) => a - b);
    expect(login.x).toBe(lifelineX[0]);
    expect(login.x + (login.points as number[][])[1][0]).toBe(lifelineX[1]);
    expect(token.x).toBe(lifelineX[1]);
    expect(token.x + (token.points as number[][])[1][0]).toBe(lifelineX[0]);
  });

  it("draws replies dashed, calls solid, and a self message as a loop back to its own lifeline", () => {
    const { skeleton } = build();
    const arrows = of("arrow", skeleton);
    expect(arrows[0].strokeStyle).toBe("solid");
    expect(arrows[2].strokeStyle).toBe("dashed");
    const self = arrows[3];
    const pts = self.points as number[][];
    expect(pts.length).toBeGreaterThanOrEqual(3);
    expect(Math.max(...pts.map((p) => p[0]))).toBeGreaterThan(20);
    expect(pts[pts.length - 1][0]).toBe(0);
  });

  it("labels every message and tags everything with the run id", () => {
    const { skeleton } = build();
    const arrows = of("arrow", skeleton);
    const labelled = arrows
      .filter((x) => x.label)
      .map((x) => (x.label as { text: string }).text);
    expect(labelled).toEqual(["login", "query user", "row", "token"]);
    for (const e of skeleton as unknown as Array<{
      customData?: { agentRunId?: string };
    }>) {
      expect(e.customData?.agentRunId).toBe("run-1");
    }
  });

  it("puts a self message's label beside its loop, where the loop stays visible", () => {
    const { skeleton } = build();
    const self = of("arrow", skeleton)[3];
    expect(self.label).toBeUndefined();
    const text = of("text", skeleton).find((x) => x.text === "hash check") as
      Loose | undefined;
    expect(text).toBeDefined();
    const loopRight =
      self.x + Math.max(...(self.points as number[][]).map((p) => p[0]));
    expect(text!.x).toBeGreaterThan(loopRight);
    expect(text!.y).toBeGreaterThanOrEqual(self.y - 10);
    expect(text!.y).toBeLessThanOrEqual(self.y + 40);
  });

  it("wraps everything in a titled frame when given a title, and reports its size", () => {
    const { skeleton, size } = build({ title: "Login flow" });
    const frame = of("frame", skeleton)[0];
    expect(frame.name).toBe("Login flow");
    expect(size.w).toBeGreaterThan(400);
    expect(size.h).toBeGreaterThan(300);
  });

  it("refuses a message to a participant that does not exist", () => {
    expect(() =>
      build({ messages: [{ from: "u", to: "zz", label: "x" }] }),
    ).toThrowError(/Unknown participant "zz"/);
  });
});
