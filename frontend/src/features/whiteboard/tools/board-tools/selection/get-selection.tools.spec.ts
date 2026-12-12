import { describe, expect, it } from "vitest";
import { checkoutBoard } from "../../utils/fixtures";
import { getSelection } from "./get-selection.tools";

describe("getSelection", () => {
  it("returns the selected elements", () => {
    const out = getSelection({
      elements: checkoutBoard(),
      selectedIds: ["auth", "cache"],
    });
    expect(out.total).toBe(2);
    expect(out.elements.map((e) => e.label).sort()).toEqual([
      "Auth Service",
      "Cache",
    ]);
  });

  it("treats selected label text as its shape and does not list it twice", () => {
    const out = getSelection({
      elements: checkoutBoard(),
      selectedIds: ["auth", "auth-text"],
    });
    expect(out.total).toBe(1);
  });

  it("is empty when nothing is selected", () => {
    expect(
      getSelection({ elements: checkoutBoard(), selectedIds: [] }),
    ).toEqual({
      total: 0,
      elements: [],
    });
  });
});
