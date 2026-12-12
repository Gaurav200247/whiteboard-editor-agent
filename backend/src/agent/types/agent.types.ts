import type { BoardShape, DecisionRecord } from '../../telemetry';

/** The user's answer to a confirmation: yes or no, and for a change to several elements, which ones they allowed. */
export interface ConfirmationAnswer {
  accepted: boolean;
  /** Indexes of the allowed items; absent means all of them. */
  items?: number[];
}

/** OpenAI-compatible chat message — the shape Mercury's chat completions API takes. */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: LlmToolCall[];
  tool_call_id?: string;
}

export interface LlmToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

export interface ToolDefinition {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

export interface LlmResponse {
  content: string | null;
  toolCalls: LlmToolCall[];
  totalTokens: number;
}

/** Everything that makes one agent differ from another; the loop itself is shared. */
export interface AgentConfig {
  name: string;
  systemPrompt: string;
  tools: ToolDefinition[];
  maxIterations: number;
}

/** An element the user attached as context; `id` is the element alias (el_xxxxxxxx). */
export interface RunSelection {
  id: string;
  label?: string;
}

export interface RunRequest {
  sessionId: string;
  prompt: string;
  selections?: RunSelection[];
  /** Earlier questions and answers in this chat, oldest first, as the browser shows them. */
  history?: ChatTurn[];
  /** The user's pictures switch; off by default. */
  images?: boolean;
}

/** One finished exchange kept as chat memory; the tool calls in between are dropped. */
export interface ChatTurn {
  prompt: string;
  answer: string;
}

export type RunStatus = 'completed' | 'failed' | 'cancelled';

export interface RunMetrics {
  iterations: number;
  llmCalls: number;
  toolCalls: number;
  totalTokens: number;
  durationMs: number;
  elementsChanged: number;
}

/** What a run gathers for telemetry as it goes; written out when it finishes. */
export interface RunTelemetry {
  /** The decision step in progress (1-based), so each tool call knows which step it belongs to. */
  step: number;
  agents: string[];
  decisions: DecisionRecord[];
  board: BoardShape | null;
  historyTurns: number;
  selections: number;
}

/** Per-run state the service methods share while a run is in progress. */
export interface RunState {
  runId: string;
  sessionId: string;
  startedAt: number;
  controller: AbortController;
  /** Per-run event counter; the browser orders events by it. */
  seq: number;
  metrics: RunMetrics;
  telemetry: RunTelemetry;
  /** Whether this run may add pictures: the user left them on and a provider is ready. */
  images: boolean;
}

/** One lookup's matching elements, with the conditions that found them. */
export interface FoundElements {
  where: unknown;
  ids: string[];
  labels: string[];
  /** Every match, which can be more than `ids` when the result was limited. */
  total: number;
}

/** State for one agent's loop inside a run. */
export interface LoopState {
  config: AgentConfig;
  /** Only these tools ever reach the browser; a hallucinated name is refused. */
  allowedTools: Set<string>;
  /** Tool results keyed by name + args, so an identical repeat call is refused. */
  resultsByCall: Map<string, string>;
  /** Calls that failed, keyed like resultsByCall, with their error, so an identical retry is refused. */
  failedCalls: Map<string, string>;
  /** How many times each tool has failed in this loop; past the limit it is switched off. */
  failuresByTool: Map<string, number>;
  /** Writes the user declined in this loop. */
  declined: number;
  /** What each declined write would have done, e.g. "Delete 3 elements". */
  declinedChanges: string[];
  /** Writes that failed or were refused before running. */
  writesFailed: number;
  /** Elements each successful lookup found, straight from the board. */
  foundElements: FoundElements[];
}

/** What the run does next, decided before every step from the request and the steps so far. */
export type NextStep = 'analyse' | 'edit' | 'answer';

/** One finished step of a run: which agent ran and what it reported. */
export interface StepRecord {
  agent: string;
  answer: string;
  elementsChanged: number;
  declined: number;
  writesFailed: number;
  foundElements: FoundElements[];
}

/** A typed decision from the decision model: the chosen option and how sure it is. */
export interface Decision<T extends string> {
  choice: T;
  confidence: number;
  /** Probability of "yes" for each yes/no question asked with the choice. */
  flags: Record<string, number>;
}
