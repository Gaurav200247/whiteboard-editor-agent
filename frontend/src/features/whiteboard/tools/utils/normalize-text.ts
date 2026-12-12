/** Lowercase, dashes and underscores as spaces, whitespace collapsed: "Orders—DB_primary" and "orders db primary" match. */
export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[-–—_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
