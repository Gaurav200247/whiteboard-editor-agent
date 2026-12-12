import { asText } from '../shared';
import { ANALYST_NAME, EDITOR_NAME } from './decision';
import type {
  AgentConfig,
  ChatMessage,
  RunRequest,
  RunSelection,
  StepRecord,
} from './types/agent.types';

export { EDITOR_NAME };

const MAX_MEMORY_TURNS = 10;
const MAX_MEMORY_ANSWER_CHARS = 2_000;
// The analyst's most recent lookups handed to the editor as exact element ids.
const MAX_HANDED_LOOKUPS = 5;
// ~30k tokens at ~4 chars/token: well inside Mercury's window, and keeps each call fast.
const CONTEXT_BUDGET_CHARS = 120_000;
const KEEP_RECENT_TOOL_RESULTS = 6;
const ELIDED_PREFIX = '[elided to save context:';

/** An agent's messages for one step: its prompt, the chat memory, then the request plus what earlier steps reported. */
export function stepMessages(
  config: AgentConfig,
  request: Pick<RunRequest, 'prompt' | 'selections' | 'history'>,
  steps: StepRecord[],
): ChatMessage[] {
  const memory = (request.history ?? []).slice(-MAX_MEMORY_TURNS);
  const isEditor = config.name === EDITOR_NAME;

  const selected = request.selections?.length
    ? `\n\n(Elements I selected for context: ${request.selections.map(selectionText).join(', ')})`
    : '';

  const done = steps.length
    ? `\n\nDone so far in this request:\n${steps
        .map((s) => `- ${s.agent}: ${s.answer}`)
        .join('\n')}${isEditor ? foundElementsBlock(steps) : ''}\n\n${
        isEditor ? 'Make the change based on that.' : 'Continue from there.'
      }`
    : '';

  return [
    { role: 'system', content: config.systemPrompt },
    ...memory.flatMap((turn): ChatMessage[] => [
      { role: 'user', content: turn.prompt },
      {
        role: 'assistant',
        content: turn.answer.slice(0, MAX_MEMORY_ANSWER_CHARS),
      },
    ]),
    { role: 'user', content: `${request.prompt}${selected}${done}` },
  ];
}

function selectionText(s: RunSelection): string {
  return s.label ? `${s.id} "${s.label}"` : s.id;
}

/**
 * The analyst's lookups as exact element ids for the editor: data from the
 * board, not a summary to re-check. Says so when a lookup showed only some.
 */
function foundElementsBlock(steps: StepRecord[]): string {
  const lookups = steps
    .filter((s) => s.agent === ANALYST_NAME)
    .flatMap((s) => s.foundElements)
    .slice(-MAX_HANDED_LOOKUPS);
  if (!lookups.length) return '';

  const lines = lookups.map((l) => {
    const where = conditionsText(l.where);
    if (!l.ids.length) return `- ${where} → no matching elements`;
    const items = l.ids
      .map((id, i) => (l.labels[i] ? `${id} "${l.labels[i]}"` : id))
      .join(', ');
    const count =
      l.total > l.ids.length
        ? ` (only ${l.ids.length} of ${l.total} shown: more match than shown — look them up before acting on all of them)`
        : ` (all ${l.total} ${l.total === 1 ? 'match' : 'matches'})`;
    return `- ${where} → ${items}${count}`;
  });
  return `\n\nElements found on the board:\n${lines.join('\n')}`;
}

/** A lookup's arguments in plain words: "type = sticky, text contains auth or db". */
function conditionsText(where: unknown): string {
  if (!where || typeof where !== 'object') return 'all elements';
  const w = where as Record<string, unknown>;
  const parts: string[] = [];
  if (w.type) parts.push(`type = ${asText(w.type)}`);
  if (w.text !== undefined) {
    const text = Array.isArray(w.text)
      ? w.text.map(asText).join(' or ')
      : asText(w.text);
    parts.push(`text ${w.match === 'equals' ? '=' : 'contains'} ${text}`);
  }
  if (w.color) parts.push(`colour = ${asText(w.color)}`);
  if (w.inFrame) parts.push(`in frame ${asText(w.inFrame)}`);
  if (w.connectedTo) parts.push(`connected to ${asText(w.connectedTo)}`);
  return parts.length ? `where ${parts.join(', ')}` : 'all elements';
}

/**
 * Past the context budget, older tool results are replaced with a short stub;
 * the most recent ones stay whole. Returns a new array.
 */
export function elideContext(
  messages: ChatMessage[],
  budget = CONTEXT_BUDGET_CHARS,
  keep = KEEP_RECENT_TOOL_RESULTS,
): ChatMessage[] {
  const total = messages.reduce((n, m) => n + (m.content?.length ?? 0), 0);
  if (total <= budget) return messages;

  const toolIndexes = messages.flatMap((m, i) =>
    m.role === 'tool' ? [i] : [],
  );
  const old = new Set(keep > 0 ? toolIndexes.slice(0, -keep) : toolIndexes);
  return messages.map((m, i) =>
    old.has(i) && m.content && !m.content.startsWith(ELIDED_PREFIX)
      ? {
          ...m,
          content: `${ELIDED_PREFIX} ${m.content.slice(0, 150)}…] Call the tool again if you need this.`,
        }
      : m,
  );
}
