import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";

// Undo reverts only what a run touched: the earlier state of every element it
// changed, and the ids of the ones it created. Elements the user edited after
// the run are not in the log, so they survive. In memory only: a reload loses it.

interface RunLog {
  before: Map<string, ExcalidrawElement>;
  created: Set<string>;
}

const logs = new Map<string, RunLog>();

function logFor(runId: string): RunLog {
  let log = logs.get(runId);
  if (!log) {
    log = { before: new Map(), created: new Set() };
    logs.set(runId, log);
  }
  return log;
}

/** Remembers elements as they were before a change. The first record of an element wins. */
export function recordBefore(runId: string, elements: readonly ExcalidrawElement[]): void {
  const log = logFor(runId);
  for (const e of elements) if (!log.before.has(e.id)) log.before.set(e.id, e);
}

export function recordCreated(runId: string, rawIds: readonly string[]): void {
  const log = logFor(runId);
  for (const id of rawIds) log.created.add(id);
}

export function hasUndo(runId: string): boolean {
  const log = logs.get(runId);
  return !!log && (log.before.size > 0 || log.created.size > 0);
}

export function clearUndo(runId: string): void {
  logs.delete(runId);
}

const bump = (e: ExcalidrawElement, patch: Record<string, unknown>): ExcalidrawElement =>
  ({
    ...e,
    ...patch,
    version: e.version + 1,
    versionNonce: Math.floor(Math.random() * 2 ** 31),
    updated: Date.now(),
  }) as ExcalidrawElement;

/** The scene with the run's changes reverted and its creations deleted; everything else is left as it is. */
export function buildUndo(runId: string, current: readonly ExcalidrawElement[]): ExcalidrawElement[] {
  const log = logs.get(runId);
  if (!log) return [...current];
  return current.map((e) => {
    const old = log.before.get(e.id);
    // The restored copy gets a newer version so Excalidraw takes it over the current one.
    if (old) return bump({ ...old, version: e.version }, {});
    if (log.created.has(e.id) && !e.isDeleted) return bump(e, { isDeleted: true });
    return e;
  });
}

/** A copy of the scene by id, taken before a write. Copies, because Excalidraw edits elements in place. */
export function snapshotScene(elements: readonly ExcalidrawElement[]): Map<string, ExcalidrawElement> {
  return new Map(elements.map((e) => [e.id, structuredClone(e)]));
}

/** What a write changed (as it was before) and which elements it created, from a snapshot and the scene after. */
export function diffScenes(
  before: ReadonlyMap<string, ExcalidrawElement>,
  after: readonly ExcalidrawElement[],
): { changed: ExcalidrawElement[]; created: string[] } {
  const changed: ExcalidrawElement[] = [];
  const created: string[] = [];
  for (const e of after) {
    const old = before.get(e.id);
    if (!old) created.push(e.id);
    else if (old.version !== e.version || old.isDeleted !== e.isDeleted) changed.push(old);
  }
  return { changed, created };
}
