export type TargetRule = "exact" | "closest" | "under" | "over" | "highest";

export interface CricketerSet {
  id: string;
  /** Career totals of each cricketer in the set (any number of cricketers). */
  values: number[];
}

export interface SetResult {
  id: string;
  total: number;
  /** total - target (undefined for the "highest" rule, which has no target). */
  difference?: number;
  absDifference?: number;
  eligible: boolean;
}

export interface CombinedOutcome {
  results: SetResult[];
  winnerIds: string[];
}

export const sumValues = (values: number[]): number => values.reduce((a, b) => a + b, 0);

/**
 * Evaluate sets of cricketers against a target.
 *
 * - exact:   only sets whose total equals the target win.
 * - closest: smallest absolute difference wins.
 * - under:   highest total that does not exceed the target wins.
 * - over:    lowest total that is at least the target wins.
 * - highest: highest total wins (target ignored).
 *
 * Tied sets all win. If no set is eligible, there are no winners.
 */
export function evaluateCombined(
  sets: CricketerSet[],
  rule: TargetRule,
  target = 0,
): CombinedOutcome {
  const results: SetResult[] = sets.map((s) => {
    const total = sumValues(s.values);
    if (rule === "highest") return { id: s.id, total, eligible: true };
    const difference = total - target;
    const eligible =
      rule === "exact" ? difference === 0
      : rule === "under" ? difference <= 0
      : rule === "over" ? difference >= 0
      : true;
    return { id: s.id, total, difference, absDifference: Math.abs(difference), eligible };
  });

  const pool = results.filter((r) => r.eligible);
  if (pool.length === 0) return { results, winnerIds: [] };

  const key = (r: SetResult): number =>
    rule === "highest" || rule === "under" ? -r.total
    : rule === "over" ? r.total
    : r.absDifference ?? 0;

  const best = Math.min(...pool.map(key));
  return { results, winnerIds: pool.filter((r) => key(r) === best).map((r) => r.id) };
}
