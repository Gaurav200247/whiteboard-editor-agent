import type { ToolHandler } from "../types";
import { connectTool } from "./diagram/connect.tools";
import { createDiagramTool } from "./diagram/create-diagram.tools";
import { getConnectionsTool } from "./connections/get-connections.tools";
import { describeBoardTool } from "./discovery/describe-board.tools";
import { readElementsTool } from "./discovery/read-elements.tools";
import { findTextTool } from "./searching/find-text.tools";
import { queryElementsTool } from "./searching/query-elements.tools";
import { getSelectionTool } from "./selection/get-selection.tools";

/** Every tool the backend can ask the browser to run, by name. */
export const BOARD_TOOLS: Record<string, ToolHandler> = {
  describe_board: describeBoardTool,
  query_elements: queryElementsTool,
  find_text: findTextTool,
  get_connections: getConnectionsTool,
  read_elements: readElementsTool,
  get_selection: getSelectionTool,
  create_diagram: createDiagramTool,
  connect: connectTool,
};

/** Runs a tool by name. Never throws: a failure comes back as `{ error }`, the shape the backend expects. */
export async function runBoardTool(name: string, args: Record<string, unknown>): Promise<unknown> {
  const handler = BOARD_TOOLS[name];
  if (!handler) return { error: `Unknown tool "${name}".` };
  try {
    return await handler(args);
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}
