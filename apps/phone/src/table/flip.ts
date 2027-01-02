/**
 * The reveal, as a count of steps. Each card takes two: face down, then face up.
 * For 3 cards: 0 first card down, 1 first card up, 2 second card down ... 5 last card up, which is the end.
 */
export const DOWN_MS = 800;
/** The last card waits longer, with the lights down. */
export const LAST_DOWN_MS = 1600;
/** How long a turned card stays before the next one. */
export const UP_MS = 1100;

export const lastStep = (cards: number) => Math.max(0, cards * 2 - 1);

export interface FlipView {
  /** Which card is on show, from 0. */
  card: number;
  up: boolean;
  /** How many cards have been turned: these count towards the totals on show. */
  turned: number;
  /** The last card is waiting to turn. */
  tense: boolean;
  done: boolean;
}

export function flipView(step: number, cards: number): FlipView {
  if (cards <= 0) return { card: 0, up: false, turned: 0, tense: false, done: true };
  const s = Math.min(Math.max(0, step), lastStep(cards));
  const card = Math.floor(s / 2), up = s % 2 === 1;
  return { card, up, turned: card + (up ? 1 : 0), tense: !up && card === cards - 1, done: s === lastStep(cards) };
}

/** How long to wait before moving on without a tap, or null at the end. */
export function flipWait(step: number, cards: number): number | null {
  const v = flipView(step, cards);
  if (v.done) return null;
  return v.up ? UP_MS : v.tense ? LAST_DOWN_MS : DOWN_MS;
}

/**
 * Rounds whose picking was seen on this visit. Only these play the flip, so reopening a saved game,
 * refreshing, or joining at the results goes straight to the result.
 */
const armed = new Set<string>();
export const armFlip = (round: string) => void armed.add(round);
export const isArmed = (round: string) => armed.has(round);
export const disarmFlip = (round: string) => void armed.delete(round);
