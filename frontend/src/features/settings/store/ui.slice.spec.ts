// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import reducer, { toggleImages } from "./ui.slice";

describe("pictures switch", () => {
  beforeEach(() => localStorage.clear());

  it("is on by default", async () => {
    expect(reducer(undefined, { type: "init" }).imagesEnabled).toBe(true);
  });

  it("flips and remembers the choice", () => {
    const off = reducer(undefined, toggleImages());
    expect(off.imagesEnabled).toBe(false);
    expect(localStorage.getItem("imagesEnabled")).toBe("false");
    expect(reducer(off, toggleImages()).imagesEnabled).toBe(true);
    expect(localStorage.getItem("imagesEnabled")).toBe("true");
  });
});
