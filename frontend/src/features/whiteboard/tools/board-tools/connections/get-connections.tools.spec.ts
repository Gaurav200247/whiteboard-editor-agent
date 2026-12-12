import { describe, expect, it } from "vitest";
import { checkoutBoard } from "../../utils/fixtures";
import { getConnections } from "./get-connections.tools";

const ctx = { elements: checkoutBoard(), selectedIds: [] as string[] };

describe("getConnections", () => {
  it("lists what an element points to and what points to it", () => {
    const out = getConnections(ctx, { element: "Orders Service" });
    expect(out.element.label).toBe("Orders Service");
    expect(out.outgoing.map((c) => c.toLabel)).toEqual(["Orders DB"]);
    expect(out.incoming.map((c) => c.fromLabel)).toEqual(["API Gateway"]);
  });

  it("includes arrow labels", () => {
    const out = getConnections(ctx, { element: "Cache" });
    expect(out.incoming[0]).toMatchObject({ fromLabel: "API Gateway", label: "reads" });
  });

  it("fails clearly for an element that is not on the board", () => {
    expect(() => getConnections(ctx, { element: "Billing" })).toThrowError(/No element "Billing"/);
  });
});
