import { describe, expect, it } from "vitest";
import { checkoutScene, el, labelled } from "./fixtures";
import {
  buildSceneIndex,
  resolveNear,
  resolveElement,
  toAlias,
  uniqueAlias,
} from "./scene-index";

describe("toAlias", () => {
  it("is stable and shaped el_ plus 8 hex digits", () => {
    expect(toAlias("abc")).toBe(toAlias("abc"));
    expect(toAlias("abc")).toMatch(/^el_[0-9a-f]{8}$/);
    expect(toAlias("abc")).not.toBe(toAlias("abd"));
  });
});

describe("resolveNear", () => {
  const board = () =>
    buildSceneIndex([
      el({ id: "frame", type: "frame", name: "Went well" }),
      ...labelled("note", "Went well", { frameId: "frame" }),
      ...labelled("other", "Ideas"),
      ...labelled("o2", "Ideas too"),
    ]);

  it("takes the frame when a frame and the note inside it share a name: a picture goes in the same column either way", () => {
    expect(resolveNear(board(), "Went well").rawId).toBe("frame");
  });

  it("still resolves a unique name and an id like resolveElement", () => {
    const index = board();
    expect(resolveNear(index, "Ideas too").rawId).toBe("o2");
    expect(resolveNear(index, toAlias("other")).rawId).toBe("other");
  });

  it("still refuses two different elements that merely look alike", () => {
    expect(() => resolveNear(board(), "Idea")).toThrowError(/ambiguous/);
  });
});

describe("buildSceneIndex decoration", () => {
  it("leaves out the plain parts a design is built from, but keeps the text on it", () => {
    const index = buildSceneIndex([
      el({ id: "pill", type: "rectangle", customData: { kind: "decor" } }),
      el({ id: "dot", type: "ellipse", customData: { kind: "decor" } }),
      el({ id: "rule", type: "line", customData: { kind: "decor" } }),
      el({
        id: "word",
        type: "text",
        text: "Sign in",
        originalText: "Sign in",
      }),
      el({ id: "box", type: "rectangle" }),
    ]);
    expect(index.items.map((i) => i.rawId).sort()).toEqual(["box", "word"]);
  });
});

describe("buildSceneIndex pictures", () => {
  it("hides icons but lists a picture, labelled with its title, as an image", () => {
    const index = buildSceneIndex([
      el({ id: "icon", type: "image", customData: { kind: "icon" } }),
      el({
        id: "pic",
        type: "image",
        customData: { kind: "picture", title: "happy" },
      }),
    ]);
    expect(index.items.map((i) => i.rawId)).toEqual(["pic"]);
    expect(index.items[0]).toMatchObject({ type: "image", label: "happy" });
  });

  it("treats an image with no tag as an icon: older boards stay tidy", () => {
    expect(buildSceneIndex([el({ id: "old", type: "image" })]).items).toEqual(
      [],
    );
  });
});

describe("buildSceneIndex", () => {
  const index = buildSceneIndex(checkoutScene());

  it("skips deleted elements", () => {
    expect(index.items.some((i) => i.rawId === "gone")).toBe(false);
  });

  it("folds bound text into its container's label and hides it as an item", () => {
    const auth = index.items.find((i) => i.rawId === "auth");
    expect(auth?.label).toBe("Auth Service");
    expect(index.items.some((i) => i.rawId === "auth-text")).toBe(false);
  });

  it("records the frame name, the type and a colour for each item", () => {
    const auth = index.items.find((i) => i.rawId === "auth");
    expect(auth).toMatchObject({
      type: "rectangle",
      frame: "Checkout service",
      color: "#2f9e44",
    });
    expect(index.items.find((i) => i.rawId === "api2")?.frame).toBeNull();
    expect(index.frames.map((f) => f.label)).toEqual(["Checkout service"]);
  });

  it("links arrows to the aliases of the elements at both ends, with their label", () => {
    expect(index.arrows).toEqual([
      {
        alias: toAlias("arrow1"),
        from: toAlias("api1"),
        to: toAlias("auth"),
        label: "calls",
      },
    ]);
  });

  it("leaves an arrow end empty when the element it pointed at was deleted", () => {
    const scene = checkoutScene().map((e) =>
      e.id === "auth" ? { ...e, isDeleted: true } : e,
    );
    expect(buildSceneIndex(scene).arrows[0].to).toBeNull();
  });

  it("calls a rectangle with sticky customData a sticky", () => {
    const scene = [
      ...labelled("note", "Idea", { customData: { kind: "sticky" } }),
    ];
    expect(buildSceneIndex(scene).items[0].type).toBe("sticky");
  });

  it("joins wrapped label lines into one line", () => {
    const scene = [
      el({
        id: "r",
        type: "rectangle",
        boundElements: [{ id: "t", type: "text" }],
      }),
      el({
        id: "t",
        type: "text",
        containerId: "r",
        text: "Payments\nService",
        originalText: "Payments\nService",
      }),
    ];
    expect(buildSceneIndex(scene).items[0].label).toBe("Payments Service");
  });

  it("picks a different alias when the natural one is taken", () => {
    const taken = new Set([toAlias("x")]);
    const alias = uniqueAlias("x", taken);
    expect(alias).not.toBe(toAlias("x"));
    expect(alias).toMatch(/^el_[0-9a-f]{8}$/);
  });

  it("gives every element its own alias across a large scene", () => {
    const scene = Array.from({ length: 2000 }, (_, i) =>
      el({ id: `e${i}`, type: "rectangle" }),
    );
    const aliases = new Set(buildSceneIndex(scene).items.map((i) => i.alias));
    expect(aliases.size).toBe(2000);
  });
});

describe("resolveElement", () => {
  const index = buildSceneIndex(checkoutScene());

  it("resolves an alias", () => {
    expect(resolveElement(index, toAlias("auth")).rawId).toBe("auth");
  });

  it("resolves a label ignoring case, dashes and spacing", () => {
    expect(resolveElement(index, "auth-service").rawId).toBe("auth");
    expect(resolveElement(index, "AUTH  service").rawId).toBe("auth");
  });

  it("resolves a unique partial label", () => {
    expect(resolveElement(index, "auth").rawId).toBe("auth");
  });

  it("refuses an ambiguous label and lists the candidates", () => {
    expect(() => resolveElement(index, "API")).toThrowError(
      /"API" is ambiguous/,
    );
    try {
      resolveElement(index, "API");
    } catch (err) {
      const message = (err as Error).message;
      expect(message).toContain(toAlias("api1"));
      expect(message).toContain(toAlias("api2"));
      expect(message).toContain("frame Checkout service");
    }
  });

  it("names what it could not find and offers close labels", () => {
    expect(() => resolveElement(index, "Billing")).toThrowError(
      /No element "Billing"/,
    );
    expect(() => resolveElement(index, toAlias("nope"))).toThrowError(
      /No element/,
    );
  });
});
