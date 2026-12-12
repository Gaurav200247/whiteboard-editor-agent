import { describe, expect, it } from "vitest";
import { ICON_NAMES, iconFile } from "./icons";

const decode = (dataUrl: string) => atob(dataUrl.split(",")[1]);

describe("icon library", () => {
  it("covers the pieces of an architecture diagram", () => {
    for (const name of [
      "server",
      "database",
      "cache",
      "queue",
      "load-balancer",
      "gateway",
      "cdn",
      "user",
      "client",
      "cloud",
      "payment",
      "cart",
      "api",
      "storage",
      "event-bus",
    ]) {
      expect(ICON_NAMES, name).toContain(name);
    }
  });

  it("renders an icon as an SVG image tinted with the given colour", () => {
    const file = iconFile("server", "#1971c2");
    expect(file.mimeType).toBe("image/svg+xml");
    expect(file.dataURL.startsWith("data:image/svg+xml;base64,")).toBe(true);
    const svg = decode(file.dataURL);
    expect(svg).toContain("<svg");
    expect(svg).toContain("#1971c2");
  });

  it("uses a stable id per icon and colour, so the same icon is stored once", () => {
    expect(iconFile("server", "#1971c2").id).toBe(
      iconFile("server", "#1971c2").id,
    );
    expect(iconFile("server", "#1971c2").id).not.toBe(
      iconFile("server", "#e03131").id,
    );
    expect(iconFile("server", "#1971c2").id).not.toBe(
      iconFile("database", "#1971c2").id,
    );
  });

  it("refuses an unknown icon and says which exist", () => {
    expect(() => iconFile("unicorn", "#000000")).toThrowError(
      /not an icon.*server/s,
    );
  });
});
