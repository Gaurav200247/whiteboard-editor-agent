import type { RunStatus } from "../agent.types";

/**
 * An event of a run other than the one on screen, while that one is running.
 * It belongs to a run that was superseded or turned away, and must not touch
 * the live run's state, history or undo log.
 */
export function isForeignRun(current: string | null, status: RunStatus, eventRunId: string | undefined): boolean {
  return status === "running" && !!current && !!eventRunId && eventRunId !== current;
}

const REJECTION_CODES = new Set(["RUN_IN_PROGRESS", "NO_SESSION"]);

/** A result for a run the backend turned away before starting it (busy tab, no connection). */
export function isRejection(result: { errorCode?: string }): boolean {
  return !!result.errorCode && REJECTION_CODES.has(result.errorCode);
}
