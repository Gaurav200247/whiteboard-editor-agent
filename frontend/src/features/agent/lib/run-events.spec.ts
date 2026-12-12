import { describe, expect, it } from "vitest";
import { isForeignRun, isRejection } from "./run-events";

describe("isForeignRun", () => {
  it("is true for an event of another run while one is on screen and running", () => {
    expect(isForeignRun("run-a", "running", "run-b")).toBe(true);
  });

  it("is false for the run on screen, for events without a run id, and when nothing is running", () => {
    expect(isForeignRun("run-a", "running", "run-a")).toBe(false);
    expect(isForeignRun("run-a", "running", undefined)).toBe(false);
    expect(isForeignRun("run-a", "done", "run-b")).toBe(false);
    expect(isForeignRun(null, "idle", "run-b")).toBe(false);
  });
});

describe("isRejection", () => {
  it("recognises a run the backend turned away without starting it", () => {
    expect(isRejection({ errorCode: "RUN_IN_PROGRESS" })).toBe(true);
    expect(isRejection({ errorCode: "NO_SESSION" })).toBe(true);
  });

  it("does not mistake an ordinary failure for one", () => {
    expect(isRejection({ errorCode: "LLM_NOT_CONFIGURED" })).toBe(false);
    expect(isRejection({})).toBe(false);
  });
});
