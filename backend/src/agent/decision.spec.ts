import { MAX_STEPS, guardDecision, repeatEnds, ruleNextStep } from './decision';
import type { Decision, NextStep, StepRecord } from './types/agent.types';

const step = (agent: string, over: Partial<StepRecord> = {}): StepRecord => ({
  agent,
  answer: '',
  elementsChanged: 0,
  declined: 0,
  writesFailed: 0,
  foundElements: [],
  ...over,
});
const analyst = () => step('analyst');
const editor = (over: Partial<StepRecord> = {}) => step('editor', over);

const pick = (
  choice: NextStep,
  confidence: number,
  wants = 0,
): Decision<NextStep> => ({
  choice,
  confidence,
  flags: { wants_change: wants },
});

describe('guardDecision', () => {
  it('follows analyse -> edit -> answer when the decision model is unreachable', () => {
    expect(guardDecision(null, [])).toEqual({
      step: 'analyse',
      guard: 'decision_unavailable',
      fallback: true,
    });
    expect(guardDecision(null, [analyst()]).step).toBe('edit');
    expect(guardDecision(null, [analyst(), editor()]).step).toBe('answer');
  });

  it('overrules an answer when a change was asked for and not made', () => {
    expect(guardDecision(pick('answer', 0.9, 0.8), [])).toEqual({
      step: 'analyse',
      guard: 'change_not_made',
      fallback: true,
    });
    expect(guardDecision(pick('answer', 0.9, 0.8), [analyst()]).step).toBe(
      'edit',
    );
  });

  it('lets an answer stand once the editor has run', () => {
    expect(
      guardDecision(pick('answer', 0.9, 0.8), [analyst(), editor()]),
    ).toEqual({
      step: 'answer',
      guard: null,
      fallback: false,
    });
  });

  it('never writes on a guess: low confidence looks first, then stops', () => {
    expect(guardDecision(pick('edit', 0.5), [])).toEqual({
      step: 'analyse',
      guard: 'low_confidence',
      fallback: true,
    });
    expect(guardDecision(pick('edit', 0.5), [analyst()]).step).toBe('answer');
  });

  it('keeps a confident pick unchanged', () => {
    expect(guardDecision(pick('edit', 0.9), [analyst()])).toEqual({
      step: 'edit',
      guard: null,
      fallback: false,
    });
  });
});

describe('ruleNextStep', () => {
  it('has no opinion before the editor has run', () => {
    expect(ruleNextStep([], null)).toBeNull();
    expect(ruleNextStep([analyst()], 0.9)).toBeNull();
  });

  it('ends the run when the user declined a change', () => {
    expect(ruleNextStep([editor({ declined: 1 })], 0.9)).toEqual({
      step: 'answer',
      guard: 'user_declined',
    });
  });

  it('asks the decision model again only when a follow-up was requested', () => {
    expect(ruleNextStep([editor()], 0.7)).toBe('ask_jev_analyse_or_answer');
    expect(ruleNextStep([editor()], 0.2)).toEqual({
      step: 'answer',
      guard: 'change_done',
    });
    expect(ruleNextStep([editor()], null)).toEqual({
      step: 'answer',
      guard: 'change_done',
    });
  });
});

describe('repeatEnds', () => {
  it('stops when the same agent would run twice in a row', () => {
    expect(repeatEnds([analyst()], 'analyse')).toBe(true);
    expect(repeatEnds([analyst()], 'edit')).toBe(false);
    expect(repeatEnds([], 'analyse')).toBe(false);
  });

  it('caps a run at 4 steps', () => {
    expect(MAX_STEPS).toBe(4);
  });
});
