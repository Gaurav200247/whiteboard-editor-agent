const LEADING_TITLE = /^\s*(?:#{1,6}\s*)?(?:\*\*|__)?\s*answer\s*:?\s*(?:\*\*|__)?\s*\n+/i;

/** Drops a heading-style first line like "**Answer**" or "## Answer:"; the panel already frames the answer. */
export function withoutLeadingTitle(text: string): string {
  return text.replace(LEADING_TITLE, "").trimStart();
}
