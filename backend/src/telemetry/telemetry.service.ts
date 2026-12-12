import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AppConfigService } from '../config';
import { asText, toErrorMessage } from '../shared';
import { redactArgs, scrubError } from './redact';

export const TELEMETRY_DIR = 'TELEMETRY_DIR';

/** The board a run worked on: element counts by type, with the id hashed. Never labels. */
export interface BoardShape {
  boardHash: string;
  counts: Record<string, number>;
  frames: number;
}

export type ToolOutcome = 'ok' | 'failed' | 'refused' | 'declined';

/** Why a guard stopped a call before it reached the browser. */
export type Refusal =
  | 'not_allowed'
  | 'repeat'
  | 'repeat_failed'
  | 'switched_off'
  | 'bad_args'
  | 'bad_write'
  | 'after_decline';

export interface ToolCallRecord {
  runId: string;
  agent: string;
  /** Which decision step of the run (1-based) the call belongs to. */
  step: number;
  tool: string;
  outcome: ToolOutcome;
  refusal?: Refusal;
  errorCode?: string;
  error?: string;
  /** How long the tool itself took, not counting the wait for the user's OK. */
  durationMs?: number;
  /** How long the user took to answer a confirmation, when one was asked. */
  waitedMs?: number;
  /** When the user allowed only some items of a change: how many of how many. */
  itemsAllowed?: { allowed: number; total: number };
  /** Size of the result the model read, as a rough token cost. */
  resultChars?: number;
  args: Record<string, unknown>;
  board: BoardShape | null;
}

export interface DecisionRecord {
  step: number;
  /** What the decision model picked, before any guard. Null when it was unreachable. */
  picked: string | null;
  /** What the run actually did. */
  chosen: string;
  confidence: number | null;
  wantsChange: number | null;
  /** Whether the request also asks for something after the change; null when not asked. */
  followUp: number | null;
  fallback: boolean;
  guard: string | null;
}

export interface RunRecord {
  runId: string;
  status: string;
  errorCode?: string;
  exhausted?: boolean;
  durationMs: number;
  agents: string[];
  decisions: DecisionRecord[];
  llmCalls: number;
  toolCalls: number;
  tokens: number;
  elementsChanged: number;
  historyTurns: number;
  selections: number;
  board: BoardShape | null;
}

/** What the user did with a finished run: the nearest thing we have to "the agent got it wrong". */
export type FeedbackAction = 'undo';

const MAX_ERROR_CHARS = 300;
const TOP_ERRORS = 5;

/**
 * Append-only telemetry for tool calls and runs, as JSON lines under
 * `telemetry/`. Writes never fail a run: a broken disk only logs a warning.
 * Summaries are computed from the files on request.
 */
@Injectable()
export class TelemetryService {
  private readonly logger = new Logger(TelemetryService.name);
  private readonly dir: string;
  private readonly toolsFile: string;
  private readonly runsFile: string;
  // One write at a time, so lines from parallel runs never interleave.
  private queue: Promise<void> = Promise.resolve();
  // Tools the agents offer the model, so the summary can list the ones never called.
  private readonly offeredTools = new Set<string>();

  constructor(
    private readonly config: AppConfigService,
    @Optional() @Inject(TELEMETRY_DIR) dir?: string,
  ) {
    this.dir = dir ?? join(process.cwd(), 'telemetry');
    this.toolsFile = join(this.dir, 'tool-calls.jsonl');
    this.runsFile = join(this.dir, 'runs.jsonl');
  }

  /** Tools the agents offer; telemetry knows nothing about agents beyond these names. */
  registerTools(names: string[]): void {
    for (const name of names) this.offeredTools.add(name);
  }

  recordToolCall(record: ToolCallRecord): void {
    this.write(this.toolsFile, {
      type: 'tool_call',
      ts: new Date().toISOString(),
      ...record,
      args: redactArgs(record.tool, record.args),
      error: record.error
        ? scrubError(record.error).slice(0, MAX_ERROR_CHARS)
        : undefined,
    });
  }

  recordRun(record: RunRecord): void {
    this.write(this.runsFile, {
      type: 'run',
      ts: new Date().toISOString(),
      ...record,
    });
  }

  recordFeedback(runId: string, action: FeedbackAction): void {
    this.write(this.runsFile, {
      type: 'feedback',
      ts: new Date().toISOString(),
      runId,
      action,
    });
  }

  /** A board's shape from describe_board's raw result, with its id hashed. */
  boardShape(result: unknown): BoardShape | null {
    if (!result || typeof result !== 'object') return null;
    const r = result as Record<string, unknown>;
    const counts: Record<string, number> = {};
    if (r.counts && typeof r.counts === 'object') {
      for (const [type, n] of Object.entries(r.counts)) {
        if (typeof n === 'number') counts[type] = n;
      }
    }
    return {
      boardHash: createHash('sha256')
        .update(asText(r.boardId ?? 'board'))
        .digest('hex')
        .slice(0, 12),
      counts,
      frames: Array.isArray(r.frames) ? r.frames.length : 0,
    };
  }

  private write(file: string, entry: object): void {
    if (!this.config.telemetryEnabled) return;
    const line = `${JSON.stringify(entry)}\n`;
    this.queue = this.queue
      .then(async () => {
        await mkdir(this.dir, { recursive: true });
        await appendFile(file, line, 'utf8');
      })
      .catch((err: unknown) =>
        this.logger.warn(`Telemetry write failed: ${toErrorMessage(err)}`),
      );
  }

  /** Per tool: how often it's called, fails, gets refused, how slow and how big its results are. */
  async toolSummary(): Promise<object> {
    const calls = await this.readLines<ToolCallRecord & { ts: string }>(
      this.toolsFile,
    );
    const byTool = new Map<string, Array<ToolCallRecord & { ts: string }>>();
    for (const call of calls) {
      const list = byTool.get(call.tool) ?? [];
      list.push(call);
      byTool.set(call.tool, list);
    }

    const tools = [...byTool.entries()]
      .map(([tool, list]) => {
        const count = (outcome: ToolOutcome) =>
          list.filter((c) => c.outcome === outcome).length;
        const ran = list.filter(
          (c) => c.outcome === 'ok' || c.outcome === 'failed',
        );
        const errors = new Map<string, number>();
        for (const c of list) {
          if (c.outcome === 'ok') continue;
          const key = c.refusal
            ? `refused: ${c.refusal}`
            : errorPattern(c.error ?? c.errorCode ?? 'unknown');
          errors.set(key, (errors.get(key) ?? 0) + 1);
        }
        return {
          tool,
          calls: list.length,
          ok: count('ok'),
          failed: count('failed'),
          refused: count('refused'),
          declined: count('declined'),
          failureRate: rate(count('failed'), ran.length),
          refusalRate: rate(count('refused'), list.length),
          avgMs: average(ran.map((c) => c.durationMs)),
          avgResultChars: average(list.map((c) => c.resultChars)),
          maxResultChars: Math.max(0, ...list.map((c) => c.resultChars ?? 0)),
          byAgent: countBy(list.map((c) => c.agent)),
          topErrors: [...errors.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, TOP_ERRORS)
            .map(([error, n]) => ({ error, count: n })),
          lastSeen: list.at(-1)?.ts,
        };
      })
      .sort((a, b) => b.calls - a.calls);

    const neverCalled = [...this.offeredTools].filter(
      (name) => !byTool.has(name),
    );

    return { totalCalls: calls.length, tools, neverCalled };
  }

  /** Over all runs: outcomes, cost, how often the decision needed a guard, and what users did after. */
  async runSummary(): Promise<object> {
    const lines = await this.readLines<
      (RunRecord & { type: 'run' }) | { type: 'feedback'; action: string }
    >(this.runsFile);
    const runs = lines.filter(
      (l): l is RunRecord & { type: 'run' } => l.type === 'run',
    );
    const feedback = lines.filter(
      (l): l is { type: 'feedback'; action: string } => l.type === 'feedback',
    );
    const decisions = runs.flatMap((r) => r.decisions);
    const changing = runs.filter((r) => r.elementsChanged > 0).length;
    const undos = feedback.filter((f) => f.action === 'undo').length;

    return {
      runs: runs.length,
      byStatus: countBy(runs.map((r) => r.status)),
      avgDurationMs: average(runs.map((r) => r.durationMs)),
      avgTokens: average(runs.map((r) => r.tokens)),
      avgToolCalls: average(runs.map((r) => r.toolCalls)),
      avgSteps: average(runs.map((r) => r.agents.length)),
      exhaustedRate: rate(runs.filter((r) => r.exhausted).length, runs.length),
      decisions: {
        total: decisions.length,
        byChoice: countBy(decisions.map((d) => d.chosen)),
        avgConfidence: average(
          decisions.map((d) => d.confidence ?? undefined),
          3,
        ),
        fallbackRate: rate(
          decisions.filter((d) => d.fallback).length,
          decisions.length,
        ),
        guards: countBy(decisions.flatMap((d) => (d.guard ? [d.guard] : []))),
      },
      feedback: countBy(feedback.map((f) => f.action)),
      undoRateOfChangingRuns: rate(undos, changing),
    };
  }

  private async readLines<T>(file: string): Promise<T[]> {
    let text: string;
    try {
      text = await readFile(file, 'utf8');
    } catch {
      return [];
    }
    return text.split('\n').flatMap((line) => {
      if (!line.trim()) return [];
      try {
        return [JSON.parse(line) as T];
      } catch {
        return [];
      }
    });
  }
}

/** An error message with its specifics blanked, so the same mistake groups together. */
function errorPattern(message: string): string {
  return message
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\d+/g, 'N')
    .slice(0, 120);
}

function rate(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 1000) / 1000 : 0;
}

/** The mean of the numbers present, rounded to `decimals` places. */
function average(values: Array<number | undefined>, decimals = 0): number {
  const numbers = values.filter((v): v is number => typeof v === 'number');
  if (!numbers.length) return 0;
  const scale = 10 ** decimals;
  const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
  return Math.round(mean * scale) / scale;
}

function countBy(values: string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const v of values) counts[v] = (counts[v] ?? 0) + 1;
  return counts;
}
