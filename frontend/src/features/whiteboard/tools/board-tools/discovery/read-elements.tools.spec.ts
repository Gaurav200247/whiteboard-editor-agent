import { describe, expect, it } from "vitest";
import { checkoutBoard } from "../../utils/fixtures";
import { toAlias } from "../../utils/scene-index";
import { readElements } from "./read-elements.tools";

const ctx = { elements: checkoutBoard(), selectedIds: [] as string[] };

describe("readElements", () => {
  it("returns details in the order asked, accepting ids or labels", () => {
    const out = readElements(ctx, { ids: ["Auth Service", toAlias("cache")] });
    expect(out.elements.map((e) => e.label)).toEqual(["Auth Service", "Cache"]);
    expect(out.elements[0]).toMatchObject({
      type: "rectangle",
      frame: "Checkout service",
      strokeColor: "#1e1e1e",
      size: { w: 100, h: 60 },
    });
    expect(out.missing).toEqual([]);
  });

  it("reports connected elements for each one", () => {
    const [orders] = readElements(ctx, { ids: ["Orders Service"] }).elements;
    expect(orders.boundTo.sort()).toEqual(
      [toAlias("gw"), toAlias("odb")].sort(),
    );
  });

  it("lists ids that are not on the board instead of failing", () => {
    const out = readElements(ctx, { ids: [toAlias("nope"), "Auth Service"] });
    expect(out.missing).toEqual([toAlias("nope")]);
    expect(out.elements).toHaveLength(1);
  });

  it("refuses to read more than 30 at once", () => {
    const ids = Array.from({ length: 31 }, (_, i) => `x${i}`);
    expect(() => readElements(ctx, { ids })).toThrowError(/30/);
  });

  it("refuses an ambiguous label rather than guessing", () => {
    const twice = [
      ...checkoutBoard(),
      ...checkoutBoard()
        .filter((e) => e.id === "auth" || e.id === "auth-text")
        .map(
          (e) =>
            ({
              ...e,
              id: `${e.id}2`,
              containerId: e.id === "auth-text" ? "auth2" : undefined,
            }) as typeof e,
        ),
    ];
    expect(() =>
      readElements(
        { elements: twice, selectedIds: [] },
        { ids: ["Auth Service"] },
      ),
    ).toThrowError(/ambiguous/);
  });
});
