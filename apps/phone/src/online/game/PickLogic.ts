/** How long the card that has just landed stays in focus before the rail moves on to the next empty slot. */
export const LAND_MS = 500;

/** The search panel's heading, from how many cards are down. */
export function pickHeading(filled: number, n: number): string {
  if (filled === 0) return "Your first card";
  if (filled >= n - 1) return "Your last card";
  return "Your next card";
}

/** Which card the rail shows: the one that has just landed, else the first empty slot (the last one when full). */
export function railFocus(landed: number | null, filled: number, n: number): number {
  return Math.min(landed ?? filled, Math.max(0, n - 1));
}

/** "Waiting for Ben and Chloe.", or a count once there are too many names to read. */
export function waitingText(names: string[]): string {
  if (names.length === 0) return "";
  return names.length > 2 ? `Waiting for ${names.length} players.` : `Waiting for ${names.join(" and ")}.`;
}

/** The players in the round who have not filled their slots, in round order. */
export function stillPicking(order: string[], countOf: (pid: string) => number, n: number): string[] {
  return order.filter((pid) => countOf(pid) < n);
}
