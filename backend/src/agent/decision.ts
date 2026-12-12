import type {
  ChatTurn,
  Decision,
  NextStep,
  StepRecord,
} from './types/agent.types';

export const MAX_STEPS = 4;
// Below this the decision isn't trusted: look first when nothing has run, otherwise stop. Never write on a guess.
export const MIN_DECISION_CONFIDENCE = 0.55;
// Above this, a requested change must be made (or attempted) before the run may answer.
export const MIN_WANTS_CHANGE = 0.6;
// Above this, the board is looked at again after the editor; below it the run answers straight away.
export const MIN_FOLLOW_UP = 0.5;

export const ANALYST_NAME = 'analyst';
export const EDITOR_NAME = 'editor';

const DECISION_MEMORY_TURNS = 3;
const DECISION_ANSWER_CHARS = 400;
const DECISION_STEP_CHARS = 1_500;

export const NEXT_STEP_QUESTION = {
  instructions:
    "Given the user's request about their whiteboard and the steps taken so far, what should happen next?",
  criteria: {
    analyse:
      'Information from the board is still needed: to answer the request, or to know exactly which elements to change.',
    edit: 'The request asks to draw, add, change, connect or remove something on the board, and it is clear exactly what.',
    answer:
      'Nothing more to do: the question is answered, the requested change was made or the user declined it, or it is small talk that needs no board data. An analyst saying what should change is not the change.',
  } satisfies Record<NextStep, string>,
};

// Asked in the same decision call as the choice, at no extra cost.
export const DECISION_FLAGS = {
  wants_change:
    "Does the user's latest request ask to draw, add, change or remove something on the board (not just look at it)?",
  follow_up:
    "Besides changing the board, does the user's latest request also ask for information that can only be given after the change (e.g. 'delete the cache box and tell me what is left')?",
};

export const STEP_AGENT_NAME: Record<Exclude<NextStep, 'answer'>, string> = {
  analyse: ANALYST_NAME,
  edit: EDITOR_NAME,
};

export interface GuardedStep {
  step: NextStep;
  guard: string | null;
  fallback: boolean;
}

/** What to do next from Jev's pick (or null when unreachable), with the safety guards applied. */
export function guardDecision(
  decision: Decision<NextStep> | null,
  steps: StepRecord[],
): GuardedStep {
  if (!decision) {
    const sequence: NextStep[] = ['analyse', 'edit', 'answer'];
    return {
      step: sequence[Math.min(steps.length, sequence.length - 1)],
      guard: 'decision_unavailable',
      fallback: true,
    };
  }

  const editorRan = steps.some((s) => s.agent === EDITOR_NAME);
  let step = decision.choice;
  let guard: string | null = null;
  let fallback = false;

  if (decision.confidence < MIN_DECISION_CONFIDENCE) {
    step = steps.length === 0 ? 'analyse' : 'answer';
    guard = 'low_confidence';
    fallback = true;
  }

  // An analyst's "delete the box" is a plan, not the change: the editor must get its turn.
  const wantsChange = decision.flags.wants_change ?? 0;
  if (step === 'answer' && wantsChange >= MIN_WANTS_CHANGE && !editorRan) {
    step = steps.length === 0 ? 'analyse' : 'edit';
    guard = 'change_not_made';
    fallback = true;
  }

  return { step, guard, fallback };
}

export type RuleOutcome =
  | null
  | 'ask_jev_analyse_or_answer'
  | { step: 'answer'; guard: 'user_declined' | 'change_done' };

/**
 * The next step when it is a rule rather than a judgement. Before the editor
 * has run there is no rule (null). After it: a decline ends the run, a made
 * change ends it unless the request also asked for something after the change.
 */
export function ruleNextStep(
  steps: StepRecord[],
  followUp: number | null,
): RuleOutcome {
  const editor = steps.find((s) => s.agent === EDITOR_NAME);
  if (!editor) return null;
  if (editor.declined > 0) return { step: 'answer', guard: 'user_declined' };
  if ((followUp ?? 0) >= MIN_FOLLOW_UP) return 'ask_jev_analyse_or_answer';
  return { step: 'answer', guard: 'change_done' };
}

/** The same agent twice in a row means the loop isn't getting anywhere. */
export function repeatEnds(
  steps: StepRecord[],
  next: Exclude<NextStep, 'answer'>,
): boolean {
  return steps.at(-1)?.agent === STEP_AGENT_NAME[next];
}

/** The state Jev decides from: the request, the last few chat turns and every step's result. */
export function decisionState(
  request: string,
  memory: ChatTurn[],
  steps: StepRecord[],
): Record<string, unknown> {
  return {
    conversation: memory.slice(-DECISION_MEMORY_TURNS).map((turn) => ({
      user: turn.prompt,
      assistant: turn.answer.slice(0, DECISION_ANSWER_CHARS),
    })),
    request,
    steps_so_far: steps.map((s) => ({
      by: s.agent,
      result: s.answer.slice(0, DECISION_STEP_CHARS),
      elements_changed: s.elementsChanged,
      changes_declined_by_user: s.declined,
      changes_failed: s.writesFailed,
    })),
    editor_has_run: steps.some((s) => s.agent === EDITOR_NAME),
    total_elements_changed: steps.reduce((n, s) => n + s.elementsChanged, 0),
  };
}
