import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/** Whole seconds until `deadline` on the server's clock, never below zero. */
export function secondsLeft(deadline: number, clockOffset: number, now: number = Date.now()): number {
  return Math.max(0, Math.ceil((deadline - (now + clockOffset)) / 1000));
}

/** What to say when the count has just passed 30 or 10 seconds. Only those two are announced. */
export function announcement(before: number, after: number): string | null {
  if (before > 10 && after <= 10 && after > 0) return "10 seconds left";
  if (before > 30 && after <= 30 && after > 10) return "30 seconds left";
  return null;
}

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return `${m}:${s}`;
}

/**
 * Time left in the round. Shows nothing when there is no limit. The last ten seconds are inverted so they stand out.
 * Screen readers hear only the 30 and 10 second marks, not every tick.
 */
export function Countdown({ deadline, clockOffset }: { deadline: number | null; clockOffset: number }) {
  const [left, setLeft] = useState(() => (deadline == null ? 0 : secondsLeft(deadline, clockOffset)));
  const [said, setSaid] = useState("");

  useEffect(() => {
    if (deadline == null) return;
    let prev = secondsLeft(deadline, clockOffset);
    setLeft(prev);
    const id = setInterval(() => {
      const next = secondsLeft(deadline, clockOffset);
      if (next === prev) return;
      const msg = announcement(prev, next);
      prev = next;
      setLeft(next);
      if (msg) setSaid(msg);
    }, 250);
    return () => clearInterval(id);
  }, [deadline, clockOffset]);

  if (deadline == null) return null;
  const urgent = left <= 10;
  return (
    <div className={cn("flex items-center justify-between border px-4 py-2", urgent ? "border-warn" : "bg-card")}>
      <span className="text-muted-foreground text-sm">Time left</span>
      <span role="timer" aria-label={`${left} seconds left`}
        className={cn("font-arcade px-2 py-1 text-2xl leading-none tabular-nums", urgent ? "bg-warn text-background" : "text-foreground")}>
        {formatClock(left)}
      </span>
      <span role="status" aria-live="polite" className="sr-only">{said}</span>
    </div>
  );
}
