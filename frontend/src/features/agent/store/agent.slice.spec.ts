import { describe, expect, it } from "vitest";
import reducer, {
  chatCleared,
  confirmationItemApproved,
  confirmationRequested,
  contextCleared,
  contextSet,
  runFinished,
  runReset,
  runStarted,
  taskFinished,
  taskStarted,
} from "./agent.slice";

const initial = reducer(undefined, { type: "@@init" });
const task = {
  id: "t1",
  agent: "analyst",
  tool: "describe_board",
  args: {},
  targetIds: [],
  kind: "read" as const,
  state: "running" as const,
  result: null,
  durationMs: null,
  view: null,
};

describe("agent slice", () => {
  it("walks a run from start to done with one finished task", () => {
    let s = reducer(initial, runStarted({ runId: "r1", prompt: "hi", selections: [] }));
    expect(s.status).toBe("running");
    s = reducer(s, taskStarted(task));
    s = reducer(s, taskFinished({ id: "t1", state: "done", result: "ok", durationMs: 12, view: null }));
    s = reducer(s, runFinished({ status: "done", elapsed: "1.2s" }));
    expect(s.status).toBe("done");
    expect(Object.values(s.tasks)).toHaveLength(1);
    expect(s.tasks.t1).toMatchObject({ state: "done", durationMs: 12 });
  });

  it("moves the finished run into the history on reset and forgets everything on a new chat", () => {
    let s = reducer(initial, runStarted({ runId: "r1", prompt: "q", selections: [] }));
    s = reducer(s, runFinished({ status: "done", elapsed: "1s" }));
    s = reducer(s, runReset());
    expect(s.status).toBe("idle");
    expect(s.history.map((t) => t.runId)).toEqual(["r1"]);
    expect(reducer(s, chatCleared()).history).toEqual([]);
  });

  it("collects approvals one item at a time without repeating one", () => {
    let s = reducer(
      initial,
      confirmationRequested({
        id: "c1",
        tool: "delete_elements",
        args: {},
        items: [
          { id: "el_a", label: "A" },
          { id: "el_b", label: "B" },
        ],
      }),
    );
    s = reducer(s, confirmationItemApproved(1));
    s = reducer(s, confirmationItemApproved(1));
    expect(s.confirmation?.approved).toEqual([1]);
  });

  it("keeps the elements waiting above the input until they are cleared", () => {
    let s = reducer(initial, contextSet([{ id: "el_a", label: "Auth" }]));
    expect(s.contextElements).toHaveLength(1);
    s = reducer(s, contextCleared());
    expect(s.contextElements).toEqual([]);
  });

  it("starts a run with the elements it was asked about and clears the draft", () => {
    let s = reducer(initial, contextSet([{ id: "el_a" }]));
    s = { ...s, draft: "typed" };
    s = reducer(s, runStarted({ runId: "r2", prompt: "p", selections: [{ id: "el_a" }] }));
    expect(s.runContext).toEqual([{ id: "el_a" }]);
    expect(s.draft).toBe("");
  });
});
