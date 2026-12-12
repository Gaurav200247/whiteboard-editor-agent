/** Extracts a message from a caught `unknown` without an `any` cast. */
export function toErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
