import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { el } from "../../whiteboard/tools/utils/fixtures";
import { buildUndo, clearUndo, diffScenes, hasUndo, recordBefore, recordCreated, snapshotScene } from "./undo-log";

const field = (e: ExcalidrawElement | undefined, key: string) => (e as unknown as Record<string, unknown>)[key];

describe("undo log", () => {
  it("reverts what the run changed or created and leaves everything else, including later user edits", () => {
    const a = el({ id: "a", type: "text", text: "Old", version: 1 });
    const c = el({ id: "c", type: "text", text: "Untouched", version: 1 });
    recordBefore("r1", [a]);
    recordCreated("r1", ["b"]);

    const afterRun = [
      el({ id: "a", type: "text", text: "New", version: 2 }),
      el({ id: "b", type: "rectangle", version: 1 }),
      el({ id: "c", type: "text", text: "User edited later", version: 5 }),
    ];
    const out = buildUndo("r1", afterRun);

    expect(field(out.find((e) => e.id === "a"), "text")).toBe("Old");
    expect(out.find((e) => e.id === "b")?.isDeleted).toBe(true);
    expect(field(out.find((e) => e.id === "c"), "text")).toBe("User edited later");
    expect(out.find((e) => e.id === "a")!.version).toBeGreaterThan(2);
    expect(c.version).toBe(1);
    clearUndo("r1");
  });

  it("keeps the earliest state when the run touches an element twice", () => {
    recordBefore("r2", [el({ id: "a", type: "text", text: "First", version: 1 })]);
    recordBefore("r2", [el({ id: "a", type: "text", text: "Second", version: 2 })]);
    const out = buildUndo("r2", [el({ id: "a", type: "text", text: "Third", version: 3 })]);
    expect(field(out[0], "text")).toBe("First");
    clearUndo("r2");
  });

  it("brings back an element the run deleted", () => {
    recordBefore("r3", [el({ id: "a", type: "rectangle", version: 1, isDeleted: false })]);
    const out = buildUndo("r3", [el({ id: "a", type: "rectangle", version: 2, isDeleted: true })]);
    expect(out[0].isDeleted).toBe(false);
    clearUndo("r3");
  });

  it("knows whether a run can be undone", () => {
    expect(hasUndo("nope")).toBe(false);
    recordCreated("r4", ["x"]);
    expect(hasUndo("r4")).toBe(true);
    clearUndo("r4");
    expect(hasUndo("r4")).toBe(false);
  });
});

describe("diffScenes", () => {
  it("separates what a write changed from what it created, ignoring what it left alone", () => {
    const before = snapshotScene([
      el({ id: "a", type: "text", text: "Old", version: 1 }),
      el({ id: "k", type: "text", text: "Same", version: 1 }),
    ]);
    const after = [
      el({ id: "a", type: "text", text: "New", version: 2 }),
      el({ id: "k", type: "text", text: "Same", version: 1 }),
      el({ id: "n", type: "rectangle", version: 1 }),
    ];
    const diff = diffScenes(before, after);
    expect(diff.changed.map((e) => e.id)).toEqual(["a"]);
    expect(field(diff.changed[0], "text")).toBe("Old");
    expect(diff.created).toEqual(["n"]);
  });

  it("snapshots by copy, so a later in-place edit does not rewrite history", () => {
    const live = el({ id: "a", type: "text", text: "Old", version: 1 });
    const before = snapshotScene([live]);
    (live as unknown as { text: string }).text = "Mutated";
    expect(field(before.get("a"), "text")).toBe("Old");
  });
});
