const DAY_MS = 24 * 60 * 60 * 1000;

/** A message time the way chat apps show it: "12:14" today, "Mon 12:14" this week, "12 Oct, 12:14" before that. */
export function formatMessageTime(at: number, now = Date.now()): string {
  const date = new Date(at);
  const time = date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  if (new Date(now).toDateString() === date.toDateString()) return time;
  if (now - at < 6 * DAY_MS) return `${date.toLocaleDateString(undefined, { weekday: "short" })} ${time}`;
  return `${date.toLocaleDateString(undefined, { day: "numeric", month: "short" })}, ${time}`;
}
