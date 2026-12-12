import { describe, expect, it } from "vitest";
import { toolView } from "./tool-views";
import { toolLabel } from "./tool-labels";

const elements = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `el_${i}`, type: "rectangle", label: `Box ${i}`, frame: null }));

describe("toolView", () => {
  it("shows up to 8 labels as chips and counts the rest", () => {
    const view = toolView("query_elements", { total: 12, elements: elements(10) });
    expect(view.summary).toBe("Found 12 elements");
    expect(view.chips).toHaveLength(9);
    expect(view.chips?.[8]).toBe("+4 more");
  });

  it("summarises a drawn diagram by what it made", () => {
    const view = toolView("create_diagram", { created: [{ id: "a", label: "API" }, { id: "b", label: "DB" }], connections: 1 });
    expect(view.summary).toBe("Drew 2 shapes and 1 connection");
    expect(view.chips).toEqual(["API", "DB"]);
  });

  it("lists connections for get_connections", () => {
    const view = toolView("get_connections", {
      element: { id: "a", label: "Orders" },
      outgoing: [{ toLabel: "Orders DB", label: "" }],
      incoming: [{ fromLabel: "Gateway", label: "calls" }],
    });
    expect(view.summary).toBe("Orders: 1 out, 1 in");
    expect(view.list).toEqual([
      { label: "→ Orders DB", value: "" },
      { label: "← Gateway", value: "calls" },
    ]);
  });

  it("falls back to a generic summary for an unknown tool or odd result", () => {
    expect(toolView("whatever", { x: 1 }).summary).toBe("Done");
    expect(toolView("describe_board", null).summary).toBe("Done");
  });
});

describe("toolLabel", () => {
  it("never shows a raw tool name", () => {
    expect(toolLabel("describe_board")).toBe("Looked over the board");
    expect(toolLabel("totally_new_tool")).not.toContain("_");
  });
});
