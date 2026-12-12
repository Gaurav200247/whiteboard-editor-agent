import { useEffect, useState } from "react";

/** Live "12.3s" label while a run is going; the frozen final value once it ends. */
export function useElapsed(startedAt: number | null, finishedElapsed: string | null, running: boolean): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [running]);
  if (finishedElapsed) return finishedElapsed;
  if (!startedAt) return "";
  return (Math.max(0, now - startedAt) / 1000).toFixed(1) + "s";
}
