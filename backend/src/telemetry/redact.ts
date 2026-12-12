const KEEP_STRINGS = new Set([
  'device',
  'variant',
  'left',
  'size',
  'direction',
  'shape',
  'type',
  'match',
  'strokeColor',
  'backgroundColor',
  'kind',
  'style',
  'arrowhead',
  'startArrowhead',
  'strokeStyle',
  'look',
  'icon',
]);

/**
 * An error message with the user's words taken out: quoted text, anything in
 * parentheses and the label lists the browser puts in its errors. Element
 * aliases stay, since they say which element without saying what it is called.
 */
export function scrubError(message: string): string {
  return message
    .replace(/"[^"]*"/g, '"…"')
    .replace(/\([^)]*\)/g, '(…)')
    .replace(/Close: [^.]*\./g, 'Close: ….')
    .replace(/Not on the board: [^.]*\./g, 'Not on the board: ….');
}

/**
 * A tool's arguments with the user's data taken out: text becomes its length,
 * lists their count, so labels and questions never reach the telemetry files.
 */
export function redactArgs(
  tool: string,
  args: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => {
      if (
        tool === 'update_elements' &&
        key === 'updates' &&
        Array.isArray(value)
      ) {
        const fields = new Set<string>();
        for (const u of value) {
          if (u && typeof u === 'object') {
            for (const f of Object.keys(u)) if (f !== 'id') fields.add(f);
          }
        }
        return [key, { count: value.length, fields: [...fields].sort() }];
      }
      if (Array.isArray(value)) return [key, { count: value.length }];
      if (typeof value === 'string') {
        return [key, KEEP_STRINGS.has(key) ? value : { len: value.length }];
      }
      if (typeof value === 'number' || typeof value === 'boolean')
        return [key, value];
      if (value && typeof value === 'object')
        return [key, { keys: Object.keys(value).length }];
      return [key, null];
    }),
  );
}
