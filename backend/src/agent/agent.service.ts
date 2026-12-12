import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

import { AppError, asText, toErrorMessage, truncateValue } from '../shared';
import {
  TelemetryService,
  type DecisionRecord,
  type ToolCallRecord,
} from '../telemetry';
import { ANALYST_CONFIG } from './agents-config/analyst.config';
import {
  EDITOR_CONFIG,
  IMAGES_OFF_NOTE,
  IMAGES_ON_NOTE,
} from './agents-config/editor.config';
import { ImagesService } from '../images';
import { elideContext, stepMessages } from './context';
import {
  DECISION_FLAGS,
  EDITOR_NAME,
  MAX_STEPS,
  NEXT_STEP_QUESTION,
  decisionState,
  guardDecision,
  repeatEnds,
  ruleNextStep,
} from './decision';
import { LlmService } from './llm.service';
import { SocketService } from './socket.service';
import {
  ADD_IMAGE,
  CONFIRM_TOOLS,
  WRITE_TOOLS,
  planWrite,
  slimResult,
  type WritePlan,
} from './tools';
import { AGENT_WS_EVENTS, type AgentWsEvent } from './types/agent.events';
import type {
  AgentConfig,
  ChatMessage,
  ChatTurn,
  FoundElements,
  LlmResponse,
  LoopState,
  NextStep,
  RunRequest,
  RunState,
  RunStatus,
  StepRecord,
  ToolDefinition,
} from './types/agent.types';

const TOOL_TIMEOUT_MS = 15_000;
// A tool that fails this often in one agent step is switched off for the rest of that step.
const MAX_FAILURES_PER_TOOL = 2;
const CONFIRMATION_TIMEOUT_MS = 120_000;
const MAX_TOOL_RESULT_CHARS = 4_000;
const MAX_MEMORY_TURNS = 10;
const MAX_MEMORY_ANSWER_CHARS = 2_000;
const MAX_SELECTIONS = 50;
const READ_CHUNK = 30;
const ALIAS = /^el_[0-9a-f]{8}$/;

const NO_ANSWER =
  "I couldn't put together an answer for that. Try rephrasing the question.";

const STEP_AGENTS: Record<Exclude<NextStep, 'answer'>, AgentConfig> = {
  analyse: ANALYST_CONFIG,
  edit: EDITOR_CONFIG,
};

/** What comes next, and the record of how that was decided. */
interface NextStepChoice {
  step: NextStep;
  confidence: number | null;
  fallback: boolean;
  record: Omit<DecisionRecord, 'step'>;
}

interface ConfirmItem {
  id: string;
  label: string;
  before?: string;
  after?: string;
}

interface ElementInfo {
  id: string;
  label?: string;
  type?: string;
  strokeColor?: string;
  backgroundColor?: string;
}

interface WriteCheck {
  description: string;
  items: ConfirmItem[];
  /** The write's browser arguments with every reference resolved to an element id. */
  args: Record<string, unknown>;
}

interface AgentOutcome {
  answer: string;
  exhausted: boolean;
  declined: number;
  writesFailed: number;
  foundElements: FoundElements[];
}

/**
 * Runs a question as a decide → act → observe loop. Before every step the
 * decision model picks what happens next from the request and every step's
 * result so far: look something up (analyst), change the board (editor) or
 * answer. Each step is one agent's own tool loop. Changes to what is already
 * on the board are confirmed with the user first. `run` never throws; every
 * run ends with exactly one `agent.run.result`.
 */
@Injectable()
export class AgentService {
  private readonly logger = new Logger(AgentService.name);
  private readonly activeRuns = new Map<string, RunState>();

  // forwardRef: SocketService hands runs to this service, and this one sends events and tool calls through it.
  constructor(
    @Inject(forwardRef(() => SocketService))
    private readonly socket: SocketService,
    private readonly llm: LlmService,
    private readonly telemetry: TelemetryService,
    private readonly images: ImagesService,
  ) {
    this.telemetry.registerTools([
      ...new Set(
        [...ANALYST_CONFIG.tools, ...EDITOR_CONFIG.tools, ADD_IMAGE].map(
          (t) => t.function.name,
        ),
      ),
    ]);
  }

  async run(request: RunRequest): Promise<void> {
    const { sessionId, prompt } = request;
    const selections = (request.selections ?? []).slice(0, MAX_SELECTIONS);

    const run: RunState = {
      runId: randomUUID(),
      sessionId,
      startedAt: Date.now(),
      controller: new AbortController(),
      seq: 0,
      metrics: {
        iterations: 0,
        llmCalls: 0,
        toolCalls: 0,
        totalTokens: 0,
        durationMs: 0,
        elementsChanged: 0,
      },
      telemetry: {
        step: 0,
        agents: [],
        decisions: [],
        board: null,
        historyTurns: request.history?.length ?? 0,
        selections: selections.length,
      },
      images: !!request.images && this.images.status().available,
    };

    const busy = [...this.activeRuns.values()].some(
      (r) => r.sessionId === sessionId,
    );
    if (busy) {
      return this.finish(run, 'failed', null, {
        error: 'A run is already in progress in this tab. Stop it first.',
        errorCode: 'RUN_IN_PROGRESS',
      });
    }
    if (!this.socket.isConnected(sessionId)) {
      return this.finish(run, 'failed', null, {
        error: 'No whiteboard connection for this run.',
        errorCode: 'NO_SESSION',
      });
    }

    this.activeRuns.set(run.runId, run);
    this.emit(run, AGENT_WS_EVENTS.RUN_STARTED, {
      prompt,
      startedAt: new Date(run.startedAt).toISOString(),
      selections,
    });

    try {
      // Chat memory comes from the browser, which keeps the conversation the user sees: the two can't drift apart.
      const memory: ChatTurn[] = (request.history ?? [])
        .slice(-MAX_MEMORY_TURNS)
        .map((turn) => ({
          prompt: turn.prompt,
          answer: turn.answer.slice(0, MAX_MEMORY_ANSWER_CHARS),
        }));
      const req = { prompt, selections, history: memory };

      // The board's shape for telemetry (counts only); a failure here never stops the run.
      run.telemetry.board = await this.silentTool(run, 'describe_board', {})
        .then((result) => this.telemetry.boardShape(result))
        .catch(() => null);

      const steps: StepRecord[] = [];
      let exhausted = false;
      // Whether the request asks for something after the change, from the latest decision that asked.
      let followUp: number | null = null;

      for (let n = 0; n < MAX_STEPS; n++) {
        const next = await this.nextStep(run, prompt, memory, steps, followUp);
        followUp = next.record.followUp ?? followUp;
        run.telemetry.step = n + 1;
        run.telemetry.decisions.push({ step: n + 1, ...next.record });
        if (next.step === 'answer') break;

        if (repeatEnds(steps, next.step)) {
          const last = run.telemetry.decisions.at(-1);
          if (last) {
            last.chosen = 'answer';
            last.guard = 'same_agent_twice';
          }
          break;
        }

        const config = this.configFor(next.step, run);
        run.telemetry.agents.push(config.name);

        // The previous step wasn't the last, so its report is reasoning on the way to the answer.
        const previous = steps.at(-1);
        if (previous) {
          this.emit(run, AGENT_WS_EVENTS.RUN_THINKING, {
            agent: previous.agent,
            iteration: run.metrics.iterations,
            text: previous.answer,
          });
        }
        this.emit(run, AGENT_WS_EVENTS.RUN_ROUTE, {
          route: next.step,
          confidence: next.confidence,
          fallback: next.fallback,
          agents: [...steps.map((s) => s.agent), config.name],
        });

        const changedBefore = run.metrics.elementsChanged;
        const outcome = await this.runAgent(
          run,
          config,
          stepMessages(config, req, steps),
        );
        if (!outcome) return this.finish(run, 'cancelled', null);

        exhausted ||= outcome.exhausted;
        steps.push({
          agent: config.name,
          answer: outcome.answer,
          elementsChanged: run.metrics.elementsChanged - changedBefore,
          declined: outcome.declined,
          writesFailed: outcome.writesFailed,
          foundElements: outcome.foundElements,
        });
      }

      // No step ran at all: nothing needed doing (small talk, a question about the chat), so the analyst just replies.
      if (steps.length === 0) {
        this.emit(run, AGENT_WS_EVENTS.RUN_ROUTE, {
          route: 'answer',
          confidence: null,
          fallback: false,
          agents: [ANALYST_CONFIG.name],
        });
        run.telemetry.agents.push(ANALYST_CONFIG.name);
        const outcome = await this.runAgent(
          run,
          ANALYST_CONFIG,
          stepMessages(ANALYST_CONFIG, req, steps),
        );
        if (!outcome) return this.finish(run, 'cancelled', null);
        exhausted = outcome.exhausted;
        steps.push({
          agent: ANALYST_CONFIG.name,
          answer: outcome.answer,
          elementsChanged: 0,
          declined: 0,
          writesFailed: 0,
          foundElements: outcome.foundElements,
        });
      }

      return this.finish(run, 'completed', steps.at(-1)?.answer ?? NO_ANSWER, {
        exhausted,
      });
    } catch (err: unknown) {
      if (run.controller.signal.aborted) {
        return this.finish(run, 'cancelled', null);
      }
      const message = toErrorMessage(err);
      this.logger.error(`Run ${run.runId} failed: ${message}`);
      return this.finish(run, 'failed', null, {
        error: message,
        errorCode: err instanceof AppError ? err.code : 'AGENT_FAILED',
      });
    }
  }

  /** Stops a run if it belongs to this session; true when there was one to stop. */
  cancel(runId: string, sessionId: string): boolean {
    const run = this.activeRuns.get(runId);
    if (!run || run.sessionId !== sessionId) return false;
    run.controller.abort();
    return true;
  }

  /** The run this session has in progress, if any. */
  activeRunId(sessionId: string): string | null {
    for (const run of this.activeRuns.values()) {
      if (run.sessionId === sessionId) return run.runId;
    }
    return null;
  }

  // ═══════════════════════════════════════════════════════════════
  // DECIDING THE NEXT STEP
  // ═══════════════════════════════════════════════════════════════

  private async nextStep(
    run: RunState,
    prompt: string,
    memory: ChatTurn[],
    steps: StepRecord[],
    followUp: number | null,
  ): Promise<NextStepChoice> {
    const rule = ruleNextStep(steps, followUp);
    if (rule && rule !== 'ask_jev_analyse_or_answer') {
      return {
        step: 'answer',
        confidence: null,
        fallback: false,
        record: {
          picked: null,
          chosen: 'answer',
          confidence: null,
          wantsChange: null,
          followUp,
          fallback: false,
          guard: rule.guard,
        },
      };
    }
    return this.decideNext(run, prompt, memory, steps);
  }

  private async decideNext(
    run: RunState,
    prompt: string,
    memory: ChatTurn[],
    steps: StepRecord[],
  ): Promise<NextStepChoice> {
    const editorRan = steps.some((s) => s.agent === EDITOR_NAME);
    // The editor carries out the whole change in its own loop, so once it has run, edit isn't on offer.
    const { edit, ...afterEditor } = NEXT_STEP_QUESTION.criteria;
    const decision = await this.llm.decide<NextStep>(
      decisionState(prompt, memory, steps),
      {
        instructions: NEXT_STEP_QUESTION.instructions,
        criteria: editorRan
          ? (afterEditor as Record<NextStep, string>)
          : { ...afterEditor, edit },
      },
      { signal: run.controller.signal, flags: DECISION_FLAGS },
    );

    const guarded = guardDecision(decision, steps);
    if (guarded.guard) this.logger.debug(`decision guard: ${guarded.guard}`);
    return {
      step: guarded.step,
      confidence: decision?.confidence ?? null,
      fallback: guarded.fallback,
      record: {
        picked: decision?.choice ?? null,
        chosen: guarded.step,
        confidence: decision?.confidence ?? null,
        wantsChange: decision ? (decision.flags.wants_change ?? 0) : null,
        followUp: decision ? (decision.flags.follow_up ?? 0) : null,
        fallback: guarded.fallback,
        guard: guarded.guard,
      },
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // ONE AGENT'S WORK — the model calls tools until it can report back
  // ═══════════════════════════════════════════════════════════════

  /** The agent for a step. Only the editor can add pictures, and only while the user has them switched on. */
  private configFor(
    step: Exclude<NextStep, 'answer'>,
    run: RunState,
  ): AgentConfig {
    const base = STEP_AGENTS[step];
    if (base.name !== EDITOR_NAME) return base;
    return {
      ...base,
      systemPrompt: `${base.systemPrompt}\n\n${run.images ? IMAGES_ON_NOTE : IMAGES_OFF_NOTE}`,
      tools: run.images ? [...base.tools, ADD_IMAGE] : base.tools,
    };
  }

  /** One agent's loop; resolves null when the run was cancelled. */
  private async runAgent(
    run: RunState,
    config: AgentConfig,
    initial: ChatMessage[],
  ): Promise<AgentOutcome | null> {
    let messages = initial;
    const loop: LoopState = {
      config,
      allowedTools: new Set(config.tools.map((t) => t.function.name)),
      resultsByCall: new Map(),
      failedCalls: new Map(),
      failuresByTool: new Map(),
      declined: 0,
      declinedChanges: [],
      writesFailed: 0,
      foundElements: [],
    };
    const changedAtStart = run.metrics.elementsChanged;
    let answer: string | null = null;

    for (let turn = 1; turn <= config.maxIterations; turn++) {
      if (run.controller.signal.aborted) return null;

      run.metrics.iterations += 1;
      const iteration = run.metrics.iterations;

      // Empty text is a status ping (the model is deciding); real reasoning carries text.
      this.emit(run, AGENT_WS_EVENTS.RUN_THINKING, {
        agent: config.name,
        iteration,
        text: '',
      });

      const response = await this.callLlm(run, messages, config.tools);
      if (response.toolCalls.length === 0) {
        answer = response.content ?? '';
        break;
      }

      if (response.content) {
        this.emit(run, AGENT_WS_EVENTS.RUN_THINKING, {
          agent: config.name,
          iteration,
          text: response.content,
        });
      }

      messages.push({
        role: 'assistant',
        content: response.content,
        tool_calls: response.toolCalls,
      });

      // Every tool_call needs a matching tool message, even on cancel or bad args, or the next request is rejected.
      for (const call of response.toolCalls) {
        let content: string;
        if (run.controller.signal.aborted) {
          content = 'Cancelled.';
        } else {
          const args = parseArgs(call.function.arguments);
          if (args) {
            content = await this.runTool(
              run,
              loop,
              call.function.name,
              args,
              iteration,
            );
          } else {
            content = 'Error: the arguments were not a valid JSON object.';
            this.recordTool(run, loop, call.function.name, {}, 'refused', {
              refusal: 'bad_args',
            });
          }
        }
        messages.push({ role: 'tool', tool_call_id: call.id, content });
      }

      // A decline ends the step: the user said no, so the answer says what was left alone, without another model call.
      if (loop.declined > 0) {
        answer = declinedAnswer(
          loop.declinedChanges,
          run.metrics.elementsChanged - changedAtStart,
        );
        break;
      }

      messages = elideContext(messages);
    }

    if (run.controller.signal.aborted) return null;

    // Ran out of turns without a report: ask for one last answer, with no more tools.
    let exhausted = false;
    if (answer === null) {
      exhausted = true;
      messages.push({
        role: 'user',
        content:
          'You have reached the step limit. Answer now with what you found or changed, and say what you could not do.',
      });
      answer = (await this.callLlm(run, messages)).content ?? '';
    }

    return {
      answer: answer.trim() ? answer : NO_ANSWER,
      exhausted,
      declined: loop.declined,
      writesFailed: loop.writesFailed,
      foundElements: loop.foundElements,
    };
  }

  private async callLlm(
    run: RunState,
    messages: ChatMessage[],
    tools?: ToolDefinition[],
  ): Promise<LlmResponse> {
    run.metrics.llmCalls += 1;
    const response = await this.llm.chat(messages, {
      tools,
      signal: run.controller.signal,
    });
    run.metrics.totalTokens += response.totalTokens;
    return response;
  }

  // ═══════════════════════════════════════════════════════════════
  // RUNNING A TOOL — read or change the board in the browser
  // ═══════════════════════════════════════════════════════════════

  /** Runs one tool in the browser. Never throws: failures come back as text the model can act on. */
  private async runTool(
    run: RunState,
    loop: LoopState,
    name: string,
    args: Record<string, unknown>,
    iteration: number,
  ): Promise<string> {
    if (!loop.allowedTools.has(name)) {
      this.recordTool(run, loop, name, args, 'refused', {
        refusal: 'not_allowed',
      });
      return `Error: "${name}" is not an available tool. Use one of: ${[...loop.allowedTools].join(', ')}.`;
    }

    const callKey = `${name}:${JSON.stringify(args)}`;
    if (loop.resultsByCall.has(callKey)) {
      this.recordTool(run, loop, name, args, 'refused', { refusal: 'repeat' });
      return `You already made this exact call, so it was not run again. Its result, again:\n${loop.resultsByCall.get(callKey) ?? ''}`;
    }

    // A failed call won't succeed by repeating it, and a tool that keeps failing is a dead end.
    const earlierFailure = loop.failedCalls.get(callKey);
    if (earlierFailure) {
      this.recordTool(run, loop, name, args, 'refused', {
        refusal: 'repeat_failed',
      });
      return `Error: this exact call already failed (${earlierFailure}). Change the arguments or try a different approach.`;
    }
    if ((loop.failuresByTool.get(name) ?? 0) >= MAX_FAILURES_PER_TOOL) {
      this.recordTool(run, loop, name, args, 'refused', {
        refusal: 'switched_off',
      });
      return `Error: ${name} has failed ${MAX_FAILURES_PER_TOOL} times in this step, so it's switched off. Answer with what you have, or use a different tool.`;
    }

    // After a decline, the other writes the model asked for in the same turn aren't put to the user.
    if (WRITE_TOOLS.has(name) && loop.declined > 0) {
      this.recordTool(run, loop, name, args, 'refused', {
        refusal: 'after_decline',
      });
      return 'Skipped: the user declined an earlier change in this request.';
    }

    let plan: WritePlan | null = null;
    if (WRITE_TOOLS.has(name)) {
      const planned = planWrite(name, args);
      if (!planned.ok) {
        loop.writesFailed += 1;
        this.recordTool(run, loop, name, args, 'refused', {
          refusal: 'bad_write',
          error: planned.error,
        });
        return `Error: ${planned.error}`;
      }
      plan = planned.plan;
    }

    const taskId = randomUUID();
    const taskStartedAt = Date.now();
    run.metrics.toolCalls += 1;

    this.emit(run, AGENT_WS_EVENTS.RUN_TASK_STARTED, {
      taskId,
      iteration,
      agent: loop.config.name,
      tool: name,
      args,
      kind: plan ? 'write' : 'read',
      targetIds: plan
        ? plan.targetIds.filter((id) => ALIAS.test(id))
        : readTargets(args),
      description: plan ? plan.description : name,
    });

    const fail = (message: string, errorCode?: string) => {
      this.emit(run, AGENT_WS_EVENTS.RUN_TASK_COMPLETED, {
        taskId,
        success: false,
        durationMs: Date.now() - taskStartedAt,
        error: message,
        errorCode,
      });
    };

    // Time spent waiting on the user's OK, kept out of the tool's own duration in telemetry.
    let waitedMs = 0;
    let keptNote = '';
    let itemsAllowed: { allowed: number; total: number } | undefined;

    try {
      let browserArgs: Record<string, unknown> = plan ? plan.browserArgs : args;

      // Changing or removing what is already on the board asks the user first.
      if (plan && CONFIRM_TOOLS.has(name)) {
        const check = await this.checkWrite(run, name, plan);
        const askedAt = Date.now();
        const answer = await this.socket.requestConfirmation(
          run.sessionId,
          {
            tool: name,
            args,
            description: check.description,
            items: check.items,
          },
          {
            timeoutMs: CONFIRMATION_TIMEOUT_MS,
            signal: run.controller.signal,
          },
        );
        waitedMs = Date.now() - askedAt;

        const allowed = check.items
          .map((_, i) => i)
          .filter((i) => (answer.items ? answer.items.includes(i) : true));
        const accepted = answer.accepted && allowed.length > 0;
        if (!accepted) {
          loop.declined += 1;
          loop.declinedChanges.push(check.description);
          fail('You declined this change', 'CONFIRMATION_REJECTED');
          this.recordTool(run, loop, name, args, 'declined', {
            durationMs: Date.now() - taskStartedAt - waitedMs,
            waitedMs,
          });
          loop.failedCalls.set(callKey, 'the user declined it');
          return 'Error: the user declined this change, so nothing was changed.';
        }

        browserArgs = check.args;
        if (allowed.length < check.items.length) {
          browserArgs = narrow(name, check.args, allowed);
          const kept = check.items.filter((_, i) => !allowed.includes(i));
          keptNote = `The user allowed only ${labels(allowed.map((i) => check.items[i]))} and chose to keep ${labels(kept)}, so those were not changed. Don't change them; say in your answer that they were kept.`;
          itemsAllowed = { allowed: allowed.length, total: check.items.length };
        }
      }

      const result = await this.socket.executeTool(
        run.sessionId,
        plan ? plan.browserTool : name,
        browserArgs,
        TOOL_TIMEOUT_MS,
        // Same id as the task, so the browser can match its tool-call to the task it shows.
        taskId,
      );

      const text = `${truncateValue(
        slimResult(name, result),
        MAX_TOOL_RESULT_CHARS,
      )}${keptNote ? `\n${keptNote}` : ''}`;
      loop.resultsByCall.set(callKey, text);
      if (name === 'query_elements' || name === 'find_text') {
        loop.foundElements.push(foundFrom(args, result));
      }
      this.recordTool(run, loop, name, args, 'ok', {
        itemsAllowed,
        durationMs: Date.now() - taskStartedAt - waitedMs,
        waitedMs: waitedMs || undefined,
        resultChars: text.length,
      });

      const touched = plan ? touchedIds(result) : [];
      run.metrics.elementsChanged += touched.length;

      this.emit(run, AGENT_WS_EVENTS.RUN_TASK_COMPLETED, {
        taskId,
        success: true,
        durationMs: Date.now() - taskStartedAt,
        resultSummary: truncateValue(result, 120),
        changedElementIds: touched.length ? touched : undefined,
        elementsChanged: touched.length || undefined,
      });
      return text;
    } catch (err: unknown) {
      const message = toErrorMessage(err);
      const errorCode = err instanceof AppError ? err.code : undefined;
      if (plan) loop.writesFailed += 1;
      fail(message, errorCode);
      this.recordTool(run, loop, name, args, 'failed', {
        durationMs: Date.now() - taskStartedAt - waitedMs,
        waitedMs: waitedMs || undefined,
        error: message,
        errorCode,
      });
      loop.failedCalls.set(callKey, message);
      loop.failuresByTool.set(name, (loop.failuresByTool.get(name) ?? 0) + 1);
      return `Error: ${message}`;
    }
  }

  /**
   * Reads the elements a write would touch (not shown to the user as a step)
   * and builds the confirmation: what each element is now and what it would
   * become. Throws when an id is no longer on the board.
   */
  private async checkWrite(
    run: RunState,
    name: string,
    plan: WritePlan,
  ): Promise<WriteCheck> {
    const read = await this.readTargets(run, plan.targetIds);

    const missing = read?.missing ?? [];
    if (missing.length) {
      throw new AppError(
        'UNKNOWN_ELEMENT',
        `Not on the board: ${missing.join(', ')}. Look the elements up again.`,
      );
    }
    const found = read?.elements ?? [];
    if (found.length < plan.targetIds.length) {
      throw new AppError(
        'UNKNOWN_ELEMENT',
        'Some of those elements are no longer on the board.',
      );
    }
    const byRef = new Map(plan.targetIds.map((ref, i) => [ref, found[i]]));
    const args = { ...plan.browserArgs };
    let items: ConfirmItem[];

    switch (name) {
      case 'update_elements': {
        const updates = plan.browserArgs.updates as Array<
          Record<string, unknown>
        >;
        items = [];
        args.updates = updates.map((u) => {
          const el = byRef.get(u.id as string) as ElementInfo;
          const fields = Object.keys(u).filter((k) => k !== 'id');
          const now = el as unknown as Record<string, unknown>;
          items.push({
            id: el.id,
            label: el.label || el.type || el.id,
            before: fields
              .map((f) => `${f}: ${asText(now[f] ?? '')}`)
              .join(', '),
            after: fields.map((f) => `${f}: ${asText(u[f])}`).join(', '),
          });
          return { ...u, id: el.id };
        });
        break;
      }
      case 'disconnect': {
        const [a, b] = found;
        args.from = a.id;
        args.to = b.id;
        items = [
          { id: a.id, label: `${a.label || a.type} → ${b.label || b.type}` },
        ];
        break;
      }
      default: {
        // delete_elements and move_into_frame: one item per element, in the order given.
        const refs = plan.browserArgs.ids as string[];
        const resolved = refs.map((ref) => byRef.get(ref) as ElementInfo);
        args.ids = resolved.map((el) => el.id);
        const frame = plan.browserArgs.frame as string | undefined;
        items = resolved.map((el) => ({
          id: el.id,
          label: el.label || el.type || el.id,
          ...(name === 'move_into_frame' ? { after: `in "${frame}"` } : {}),
        }));
      }
    }

    const shown = items
      .slice(0, 4)
      .map((i) => i.label)
      .join(', ');
    const more = items.length > 4 ? ` and ${items.length - 4} more` : '';
    return { description: `${plan.description}: ${shown}${more}`, items, args };
  }

  // ═══════════════════════════════════════════════════════════════
  // TALKING TO THE BROWSER AND TELEMETRY
  // ═══════════════════════════════════════════════════════════════

  /** The silent read behind a confirmation, in chunks: the browser reads at most 30 elements per call. */
  private async readTargets(
    run: RunState,
    ids: string[],
  ): Promise<{ elements: ElementInfo[]; missing: string[] }> {
    const elements: ElementInfo[] = [];
    const missing: string[] = [];
    for (let i = 0; i < ids.length; i += READ_CHUNK) {
      const part = (await this.silentTool(run, 'read_elements', {
        ids: ids.slice(i, i + READ_CHUNK),
      })) as { elements?: ElementInfo[]; missing?: string[] } | null;
      elements.push(...(part?.elements ?? []));
      missing.push(...(part?.missing ?? []));
    }
    return { elements, missing };
  }

  private emit(run: RunState, event: AgentWsEvent, payload: object): void {
    run.seq += 1;
    this.socket.emit(run.sessionId, event, {
      runId: run.runId,
      ...payload,
      seq: run.seq,
      ts: new Date().toISOString(),
    });
  }

  private finish(
    run: RunState,
    status: RunStatus,
    finalAnswer: string | null,
    extra: { exhausted?: boolean; error?: string; errorCode?: string } = {},
  ): void {
    this.activeRuns.delete(run.runId);
    run.metrics.durationMs = Date.now() - run.startedAt;

    this.emit(run, AGENT_WS_EVENTS.RUN_RESULT, {
      status,
      finalAnswer,
      metrics: run.metrics,
      ...extra,
    });

    const { durationMs, iterations, toolCalls, totalTokens, elementsChanged } =
      run.metrics;
    this.telemetry.recordRun({
      runId: run.runId,
      status,
      errorCode: extra.errorCode,
      exhausted: extra.exhausted,
      durationMs,
      agents: run.telemetry.agents,
      decisions: run.telemetry.decisions,
      llmCalls: run.metrics.llmCalls,
      toolCalls,
      tokens: totalTokens,
      elementsChanged,
      historyTurns: run.telemetry.historyTurns,
      selections: run.telemetry.selections,
      board: run.telemetry.board,
    });
    this.logger.log(
      `Run ${run.runId} ${status} in ${durationMs}ms: ${iterations} iterations, ${toolCalls} tool calls, ${elementsChanged} elements changed, ${totalTokens} tokens`,
    );
  }

  private recordTool(
    run: RunState,
    loop: LoopState,
    tool: string,
    args: Record<string, unknown>,
    outcome: ToolCallRecord['outcome'],
    extra: Partial<
      Pick<
        ToolCallRecord,
        | 'refusal'
        | 'error'
        | 'errorCode'
        | 'durationMs'
        | 'waitedMs'
        | 'resultChars'
        | 'itemsAllowed'
      >
    > = {},
  ): void {
    this.telemetry.recordToolCall({
      runId: run.runId,
      agent: loop.config.name,
      step: run.telemetry.step,
      tool,
      outcome,
      args,
      board: run.telemetry.board,
      ...extra,
    });
  }

  /** A tool call the agent needs for itself, not one the model asked for, so it isn't shown or counted. */
  private silentTool(
    run: RunState,
    name: string,
    args: Record<string, unknown>,
  ): Promise<unknown> {
    return this.socket.executeTool(run.sessionId, name, args, TOOL_TIMEOUT_MS);
  }
}

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

function parseArgs(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Element ids a read tool's arguments point at, so the browser can outline them while it runs. */
function readTargets(args: Record<string, unknown>): string[] {
  const refs = [
    args.element,
    args.connectedTo,
    ...(Array.isArray(args.ids) ? (args.ids as unknown[]) : []),
  ];
  return refs.filter(
    (r): r is string => typeof r === 'string' && ALIAS.test(r),
  );
}

/** The ids a write created or changed, from the browser's result. */
function touchedIds(result: unknown): string[] {
  const r = (result ?? {}) as { changedIds?: unknown; createdIds?: unknown };
  const ids = [r.changedIds, r.createdIds].flatMap((v) =>
    Array.isArray(v)
      ? (v as unknown[]).filter((x): x is string => typeof x === 'string')
      : [],
  );
  return [...new Set(ids)];
}

/** The elements a query_elements or find_text call found, from its raw result. */
function foundFrom(
  args: Record<string, unknown>,
  result: unknown,
): FoundElements {
  const r = (result ?? {}) as { elements?: unknown; total?: unknown };
  const elements = Array.isArray(r.elements)
    ? (r.elements as Array<{ id?: unknown; label?: unknown }>).filter(
        (e): e is { id: string; label?: unknown } => typeof e.id === 'string',
      )
    : [];
  return {
    where: args,
    ids: elements.map((e) => e.id),
    labels: elements.map((e) => (typeof e.label === 'string' ? e.label : '')),
    total: typeof r.total === 'number' ? r.total : elements.length,
  };
}

/** The write's arguments cut down to the items the user allowed (indexes into the confirmation). */
function narrow(
  tool: string,
  args: Record<string, unknown>,
  allowed: number[],
): Record<string, unknown> {
  if (tool === 'update_elements') {
    const updates = args.updates as unknown[];
    return { ...args, updates: allowed.map((i) => updates[i]) };
  }
  if (tool === 'delete_elements' || tool === 'move_into_frame') {
    const ids = args.ids as string[];
    return { ...args, ids: allowed.map((i) => ids[i]) };
  }
  return args;
}

function labels(items: ConfirmItem[]): string {
  return items.map((i) => `"${i.label}"`).join(', ');
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * The answer when the user declines a change: what was left alone, and what
 * was already changed earlier in the step, if anything (Undo still reverts it).
 */
function declinedAnswer(changes: string[], elementsChanged: number): string {
  const what = changes.map((c) => `**${c}**`).join('; ');
  const kept = elementsChanged
    ? ` Changes made before that (${plural(elementsChanged, 'element')}) are still in place; use Undo to revert them.`
    : ' The board is unchanged.';
  return `Okay, I didn't make that change. You declined: ${what}.${kept}`;
}
