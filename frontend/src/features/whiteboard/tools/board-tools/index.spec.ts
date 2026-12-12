import { describe, expect, it } from "vitest";
import { BOARD_TOOLS, runBoardTool } from "./index";

describe("board tool registry", () => {
  it("offers every read tool the backend can call", () => {
    for (const name of [
      "describe_board",
      "query_elements",
      "find_text",
      "get_connections",
      "read_elements",
      "get_selection",
    ]) {
      expect(BOARD_TOOLS[name], name).toBeTypeOf("function");
    }
  });

  it("answers an unknown tool with an error object instead of throwing", async () => {
    expect(await runBoardTool("nope", {})).toEqual({ error: expect.stringContaining("nope") as string });
  });

  it("turns a failing tool into an error object, e.g. while the board is still loading", async () => {
    const out = (await runBoardTool("describe_board", {})) as { error: string };
    expect(out.error).toMatch(/not ready/i);
  });
});
