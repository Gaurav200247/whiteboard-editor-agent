let runId: string | undefined;

/** The agent run in progress, set by the engine so elements the agent creates are tagged with it. */
export function setCurrentRunId(id: string | undefined): void {
  runId = id;
}

export function currentRunId(): string | undefined {
  return runId;
}
