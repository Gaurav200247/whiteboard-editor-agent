/** Max characters of any single tool result rendered into a prompt or log. */
const MAX_RESULT_CHARS = 800;

/**
 * Safely stringifies a tool result for inclusion in a prompt, truncated to
 * `maxChars` so large reads cannot blow up the context window.
 */
export function truncateValue(
  value: unknown,
  maxChars = MAX_RESULT_CHARS,
): string {
  let text: string;
  try {
    text =
      typeof value === 'string'
        ? value
        : (JSON.stringify(value) ?? String(value));
  } catch {
    text = String(value);
  }

  if (!text || text === 'undefined' || text === '{}')
    return '(no data returned)';
  if (text.length > maxChars) {
    return `${text.slice(0, maxChars)}… [truncated, ${text.length} chars total]`;
  }
  return text;
}
