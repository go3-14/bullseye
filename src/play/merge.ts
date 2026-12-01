/** Per-statistic merge rules for the phone game's player data. */
export type Parts = [number, number, number];

export const nz = (p: Parts | null | undefined): Parts | null => (p && p[0] + p[1] + p[2] > 0 ? p : null);

/**
 * Per format, the higher of a list figure and the ball-by-ball figure.
 * Ball-by-ball data only covers some matches, so it is a lower bound; a higher
 * ball-by-ball figure means the list has not caught up with recent matches yet.
 */
export function combine(list: Parts | null | undefined, ball: Parts | null | undefined): Parts | null {
  if (!list) return ball ?? null;
  return [0, 1, 2].map((i) => Math.max(list[i]!, ball?.[i] ?? 0)) as Parts;
}

export interface StatSources {
  /** Verified Cricinfo figures (home refresh). */
  scraped?: Parts | null;
  /** Figures checked against published sources (retired legends). undefined = not checked. */
  checked?: Parts | null;
  /** Wikipedia per-country list figures, summed across countries. */
  list?: Parts | null;
  /** Typed from memory (legends, only where unchecked). */
  memory?: Parts | null;
  /** Cricsheet ball-by-ball totals. */
  ball?: Parts | null;
}

/**
 * Pick one statistic's figures and its source code:
 * c Cricinfo > v checked > w Wikipedia list (raised to ball-by-ball where higher) > m memory > a ball-by-ball.
 * A checked all-zero line means "none" ("-").
 */
export function pickStat(s: StatSources): [Parts | null, string] {
  if (s.scraped) return nz(s.scraped) ? [s.scraped, "c"] : [null, "-"];
  if (s.checked) return nz(s.checked) ? [s.checked, "v"] : [null, "-"];
  if (s.list) {
    const p = nz(combine(s.list, s.ball));
    return p ? [p, "w"] : [null, "-"];
  }
  if (s.memory) return [s.memory, "m"];
  const b = nz(s.ball);
  return b ? [b, "a"] : [null, "-"];
}
