import { getBoardApi } from "../../../lib/board-api";
import type { ToolHandler } from "../../types";
import { buildSceneIndex } from "../../utils";
import { currentRunId } from "../run-context";
import {
  FRAME_PADDING,
  attachExistingBindings,
  chooseOrigin,
} from "./diagram-skeleton";
import {
  buildSequenceSkeleton,
  type SequenceMessage,
  type SequenceParticipant,
} from "./sequence-skeleton";

interface Args {
  participants: SequenceParticipant[];
  messages: SequenceMessage[];
  title?: string;
  near?: string;
}

/** Draws a sequence diagram in free space: participants, lifelines and time-ordered messages. */
export const createSequenceDiagramTool: ToolHandler = async (raw) => {
  const args = raw as unknown as Args;
  const api = getBoardApi();
  // Loaded on demand: the converter needs a browser, and tests import the tool registry without one.
  const { convertToExcalidrawElements, CaptureUpdateAction } =
    await import("@excalidraw/excalidraw");

  const live = api.getSceneElements();
  // The size is needed to find room before the final positions are known.
  const probe = buildSequenceSkeleton({
    participants: args.participants,
    messages: args.messages,
    origin: { x: 0, y: 0 },
  });
  const origin = chooseOrigin(
    live,
    probe.size,
    args.near,
    args.title ? FRAME_PADDING : undefined,
  );
  const { skeleton, participantIds } = buildSequenceSkeleton({
    participants: args.participants,
    messages: args.messages,
    origin,
    title: args.title,
    runId: currentRunId(),
  });

  const created = convertToExcalidrawElements(skeleton, {
    regenerateIds: false,
  });
  const next = attachExistingBindings(
    created,
    api.getSceneElementsIncludingDeleted(),
    [],
  );
  api.updateScene({
    elements: [...next.current, ...next.created],
    captureUpdate: CaptureUpdateAction.IMMEDIATELY,
  });

  const after = buildSceneIndex(api.getSceneElements());
  const alias = (rawId: string) => after.rawToAlias.get(rawId);
  return {
    created: args.participants.flatMap((p) => {
      const id = alias(participantIds[p.id]);
      return id ? [{ id, label: p.label }] : [];
    }),
    participants: args.participants.length,
    messages: args.messages.length,
    createdIds: [...new Set(created.flatMap((e) => alias(e.id) ?? []))],
    changedIds: [],
  };
};
