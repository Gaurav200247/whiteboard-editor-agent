import { describe, expect, it } from "vitest";
import { checkoutBoard, el } from "../../utils/fixtures";
import { buildSceneIndex } from "../../utils";
import { buildConnect } from "./connect.tools";

const board = () =>
  buildSceneIndex([
    ...checkoutBoard().map((e) =>
      e.id === "cache" ? ({ ...e, x: 400, y: 300 } as typeof e) : e,
    ),
    el({ id: "unused", type: "rectangle", x: 900, y: 900 }),
  ]);

describe("buildConnect", () => {
  it("resolves both ends by label and binds the arrow to each of them", () => {
    const out = buildConnect(
      board(),
      { from: "Cache", to: "Auth Service", label: "warms" },
      { runId: "r1", newId: () => "arrow-1" },
    );
    expect(out.existingBindings).toEqual([
      { arrowId: "arrow-1", side: "start", elementId: "cache" },
      { arrowId: "arrow-1", side: "end", elementId: "auth" },
    ]);
    expect(out.skeleton).toMatchObject({
      type: "arrow",
      id: "arrow-1",
      label: { text: "warms" },
      customData: { agentRunId: "r1" },
    });
  });

  it("fails clearly when an end is not on the board", () => {
    expect(() =>
      buildConnect(
        board(),
        { from: "Cache", to: "Billing" },
        { newId: () => "x" },
      ),
    ).toThrowError(/No element "Billing"/);
  });

  it("refuses to connect an element to itself", () => {
    expect(() =>
      buildConnect(
        board(),
        { from: "Cache", to: "cache" },
        { newId: () => "x" },
      ),
    ).toThrowError(/itself/);
  });
});
