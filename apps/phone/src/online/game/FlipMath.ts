import type { PickView } from "@cricket/shared";
import { cardName } from "@/table/BigCard";

/** How long the last card stays up before the result settles. */
export const HOLD_MS = 900;

/** Cards in the reveal: the most picks anyone in the round has, so rivals' later picks still count. */
export function flipCards(picks: Record<string, unknown[]>): number {
  return Math.max(0, ...Object.values(picks).map((list) => list.length));
}

/** A player's total once their first `k` picks are turned. A pick with no total yet counts as nothing. */
export function totalAfter(picks: PickView[], k: number): number {
  return picks.slice(0, Math.max(0, k)).reduce((sum, p) => sum + (p.total ?? 0), 0);
}

/** Your own total against the target: "15,240 to go", "669 over", or "On target". */
export function toGoText(total: number, target: number, fmt: (n: number) => string): string {
  const d = target - total;
  return d > 0 ? `${fmt(d)} to go` : d < 0 ? `${fmt(-d)} over` : "On target";
}

/** A rival's total while the last card waits: "needs 4,210", "900 over", or "On target". */
export function needsText(total: number, target: number, fmt: (n: number) => string): string {
  const d = target - total;
  return d > 0 ? `needs ${fmt(d)}` : d < 0 ? `${fmt(-d)} over` : "On target";
}

/**
 * What a rival's row says in the middle. Their pick's surname, to leave room for the rival's own name, shows as soon as its card is on show, and its number
 * only once it is turned. While the last card waits, the row says how far they still have to go.
 */
export function rivalLine(picks: PickView[], view: { card: number; up: boolean; tense: boolean }, total: number,
  target: number, fmt: (n: number) => string): string {
  if (view.tense) return needsText(total, target, fmt);
  const pick = picks[view.card];
  if (!pick) return "No pick";
  const surname = cardName(pick.name, "cricket")[1];
  return view.up ? `${surname} ${pick.total == null ? "?" : fmt(pick.total)}` : surname;
}

/**
 * The order of rival rows: seat order while the cards turn, then closest first once the flip is done.
 * Anyone the server did not rank goes last.
 */
export function rowSlots(rivals: string[], closest: string[], sorted: boolean): string[] {
  if (!sorted) return rivals;
  const rank = (pid: string) => { const i = closest.indexOf(pid); return i < 0 ? Infinity : i; };
  return [...rivals].sort((a, b) => (rank(a) === rank(b) ? 0 : rank(a) < rank(b) ? -1 : 1));
}

/** The line a screen reader hears once the result is in. */
export function roundHeadline(winners: string[]): string {
  if (winners.length > 1) return `Tie: ${winners.join(" and ")}`;
  return winners.length ? `${winners[0]} wins` : "Nobody won this round";
}
