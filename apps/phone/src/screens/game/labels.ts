import { pickValue, sum } from "@/game/rules";
import type { Pick } from "@/game/types";

/** The heading over the search panel: which of a player's cards it is filling (k from 0 of n). */
export function slotHeading(name: string, k: number, n: number): string {
  const which = k === 0 ? "first card" : k >= n - 1 ? "last card" : "next card";
  return `${name}'s ${which}`;
}

/** The round's headline: who takes it, in words. Names come in seat order. */
export function winnerHeadline(winners: string[]): string {
  if (winners.length === 0) return "Nobody won this round.";
  if (winners.length === 1) return `${winners[0]} takes it.`;
  return `${winners.slice(0, -1).join(", ")} and ${winners[winners.length - 1]} share it.`;
}

/** Columns for the flip grid: one card per player, two across up to four players, three beyond. */
export function gridColumns(players: number): number {
  if (players <= 1) return 1;
  return players <= 4 ? 2 : 3;
}

/** Where a running total stands against the target, while the last card is still face down. */
export function gapLine(target: number, total: number, format: (n: number) => string): string {
  const d = total - target;
  if (d === 0) return "On target";
  return d < 0 ? `needs ${format(-d)}` : `${format(d)} over`;
}

/** The total of the first `turned` picks, counting corrected and typed values. */
export const runningTotal = (picks: Pick[], turned: number): number =>
  sum(picks.slice(0, turned).map((p) => pickValue(p) ?? 0));
