import { describe, expect, it } from "vitest";
import { el } from "../tools/utils/fixtures";
import { sceneSignature } from "./scene-signature";

describe("sceneSignature", () => {
  const base = () => [el({ id: "a", type: "rectangle", version: 3 }), el({ id: "b", type: "rectangle", version: 5 })];

  it("stays the same while nothing is edited", () => {
    expect(sceneSignature(base())).toBe(sceneSignature(base()));
  });

  it("changes when an element is edited", () => {
    const edited = base();
    edited[0] = el({ id: "a", type: "rectangle", version: 4 });
    expect(sceneSignature(edited)).not.toBe(sceneSignature(base()));
  });

  it("changes when an element is deleted and again when it is brought back (as Undo does)", () => {
    const original = base();
    const deleted = [el({ id: "a", type: "rectangle", version: 4, isDeleted: true }), original[1]];
    const restored = [el({ id: "a", type: "rectangle", version: 5, isDeleted: false }), original[1]];
    expect(sceneSignature(deleted)).not.toBe(sceneSignature(original));
    expect(sceneSignature(restored)).not.toBe(sceneSignature(deleted));
  });

  it("changes when an element is added", () => {
    expect(sceneSignature([...base(), el({ id: "c", type: "rectangle", version: 1 })])).not.toBe(sceneSignature(base()));
  });
});
