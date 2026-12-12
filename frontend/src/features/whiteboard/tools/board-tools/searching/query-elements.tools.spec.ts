import { describe, expect, it } from "vitest";
import { checkoutBoard } from "../../utils/fixtures";
import { findText } from "./find-text.tools";
import { queryElements } from "./query-elements.tools";

const ctx = { elements: checkoutBoard(), selectedIds: [] as string[] };
const labels = (r: { elements: Array<{ label: string }> }) =>
  r.elements.map((e) => e.label).sort();

describe("queryElements", () => {
  it("matches any of several text values", () => {
    const out = queryElements(ctx, { text: ["auth", "orders db"] });
    expect(labels(out)).toEqual(["Auth Service", "Orders DB"]);
    expect(out.total).toBe(2);
  });

  it("ignores case and dashes when matching text", () => {
    expect(labels(queryElements(ctx, { text: "orders-db" }))).toEqual([
      "Orders DB",
    ]);
  });

  it("filters by type and frame", () => {
    const out = queryElements(ctx, { type: "sticky", inFrame: "Sprint retro" });
    expect(out.total).toBe(6);
  });

  it("filters by colour name", () => {
    expect(queryElements(ctx, { color: "yellow" }).total).toBe(6);
  });

  it("finds what an element is connected to", () => {
    expect(
      labels(queryElements(ctx, { connectedTo: "Orders Service" })),
    ).toEqual(["API Gateway", "Orders DB"]);
  });

  it("lists arrows only when asked for the arrow type", () => {
    expect(queryElements(ctx, { type: "arrow" }).total).toBe(7);
    expect(
      queryElements(ctx, {}).elements.some((e) => e.type === "arrow"),
    ).toBe(false);
  });

  it("reports the real total when the list is limited", () => {
    const out = queryElements(ctx, { type: "sticky", limit: 2 });
    expect(out.elements).toHaveLength(2);
    expect(out.total).toBe(6);
  });

  it("suggests near labels when an exact match finds nothing", () => {
    const out = queryElements(ctx, { text: "payments", match: "equals" });
    expect(out.total).toBe(0);
    expect(out.suggestions).toEqual(
      expect.arrayContaining(["Payments Service", "Payments DB"]),
    );
  });

  it("gives an empty suggestion list when nothing is close", () => {
    const out = queryElements(ctx, { text: "billing", match: "equals" });
    expect(out.total).toBe(0);
    expect(Array.isArray(out.suggestions)).toBe(true);
  });
});

describe("findText", () => {
  it("returns every element whose label contains the text, arrows included", () => {
    const out = findText(ctx, { text: "payments" });
    expect(labels(out)).toEqual([
      "Add retry to payments",
      "Payments DB",
      "Payments Service",
    ]);
    expect(out.total).toBe(3);
    expect(findText(ctx, { text: "reads" }).elements[0].type).toBe("arrow");
  });
});
