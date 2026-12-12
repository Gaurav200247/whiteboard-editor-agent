import { maybeBoardApi, onBoardChange } from "../../whiteboard/lib/board-api";
import { buildSceneIndex } from "../../whiteboard/tools/utils";
import type { RunSelection } from "../agent.types";

const SETTLE_MS = 250;
const MAX_SELECTED = 50;

/**
 * Watches what the user selects on the board and reports each settled,
 * non-empty selection, so it can wait above the input as context. Emptying the
 * selection does not clear it: the elements stay attached until sent or removed.
 */
export function watchSelection(onSelect: (selection: RunSelection[]) => void): () => void {
  let last = "";
  let timer: ReturnType<typeof setTimeout> | undefined;

  const unsubscribe = onBoardChange(() => {
    const api = maybeBoardApi();
    if (!api) return;
    const ids = Object.keys(api.getAppState().selectedElementIds);
    const key = [...ids].sort().join(",");
    if (key === last) return;
    last = key;
    clearTimeout(timer);
    if (!ids.length) return;
    // Selecting by dragging changes the selection many times a second; only the settled one counts.
    timer = setTimeout(() => {
      const index = buildSceneIndex(api.getSceneElements());
      const aliases = new Set(ids.flatMap((id) => index.rawToAlias.get(id) ?? []));
      const selection = [...aliases].slice(0, MAX_SELECTED).flatMap((alias) => {
        const item = index.byAlias.get(alias);
        return item ? [{ id: alias, label: item.label || item.type }] : [];
      });
      if (selection.length) onSelect(selection);
    }, SETTLE_MS);
  });

  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}
