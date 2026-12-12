import { describe, expect, it } from "vitest";
import {
  PICTURE_SIZES,
  buildPictureSkeleton,
  placementNote,
} from "./picture-skeleton";

type Loose = Record<string, unknown>;
const base = {
  fileId: "pic-1",
  aspect: 2,
  size: "medium" as const,
  origin: { x: 100, y: 50 },
  title: "happy",
  runId: "run-1",
};

describe("buildPictureSkeleton", () => {
  it("scales the longest side to the size and keeps the picture's shape", () => {
    const { skeleton, bounds } = buildPictureSkeleton(base);
    const image = skeleton[0] as Loose;
    expect(image).toMatchObject({
      type: "image",
      fileId: "pic-1",
      status: "saved",
      x: 100,
      y: 50,
    });
    expect(image.width).toBe(PICTURE_SIZES.medium);
    expect(image.height).toBe(PICTURE_SIZES.medium / 2);
    expect(bounds).toEqual({
      w: PICTURE_SIZES.medium,
      h: PICTURE_SIZES.medium / 2,
    });
  });

  it("tags the picture as content, with its title and the run, so it can be found and removed later", () => {
    const image = buildPictureSkeleton(base).skeleton[0] as Loose;
    expect(image.customData).toEqual({
      agentRunId: "run-1",
      kind: "picture",
      title: "happy",
    });
  });

  it("puts a caption under the picture, grouped with it", () => {
    const { skeleton, bounds } = buildPictureSkeleton({
      ...base,
      caption: "Delighted",
    });
    const [image, text] = skeleton as Loose[];
    expect(text).toMatchObject({ type: "text", text: "Delighted" });
    expect(text.y as number).toBeGreaterThan(
      (image.y as number) + (image.height as number) - 1,
    );
    expect((text.groupIds as string[])[0]).toBe(
      (image.groupIds as string[])[0],
    );
    expect(bounds.h).toBeGreaterThan(PICTURE_SIZES.medium / 2);
  });

  it("centres the caption under the picture: a centred text is anchored by its middle, not its left edge", () => {
    const [image, text] = buildPictureSkeleton({
      ...base,
      caption: "Delighted",
    }).skeleton as Loose[];
    expect(text.textAlign).toBe("center");
    expect(text.x).toBe((image.x as number) + (image.width as number) / 2);
  });

  it("has no group and no caption when there is no caption", () => {
    const { skeleton } = buildPictureSkeleton(base);
    expect(skeleton).toHaveLength(1);
    expect((skeleton[0] as Loose).groupIds).toBeUndefined();
  });

  it("offers three sizes, small to large", () => {
    expect(PICTURE_SIZES.small).toBeLessThan(PICTURE_SIZES.medium);
    expect(PICTURE_SIZES.medium).toBeLessThan(PICTURE_SIZES.large);
  });
});

describe("placementNote", () => {
  it("says where a picture went, so the answer can report it truthfully", () => {
    expect(placementNote("Went well")).toBe("below Went well");
    expect(placementNote()).toBe("in free space on the board");
  });
});
