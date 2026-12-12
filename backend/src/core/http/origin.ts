/** A browser page always sends its Origin; clients that send none (curl, tests) are not web pages. */
export function isAllowedOrigin(
  origin: string | undefined,
  allowed: readonly string[],
): boolean {
  return origin === undefined || allowed.includes(origin);
}
