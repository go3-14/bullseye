import { DEFAULT_SCORING, type Guess, type ScoredGuess, type ScoringConfig } from "./types";

/**
 * Score every guess against the actual value.
 *
 * - Closest guesses rank first; ties share a placement (1, 1, 3, ...).
 * - A guess equal to the actual value earns `exactPoints` instead of the
 *   placement points.
 * - Otherwise points come from `placementPoints[placement - 1]` (0 if absent).
 *
 * Results are returned in placement order, then in input order for ties.
 */
export function scoreRound(
  guesses: Guess[],
  actual: number,
  config: ScoringConfig = DEFAULT_SCORING,
): ScoredGuess[] {
  if (!Number.isFinite(actual) || actual < 0) {
    throw new RangeError("actual must be a non-negative finite number");
  }
  for (const g of guesses) {
    if (!Number.isFinite(g.value) || g.value < 0) {
      throw new RangeError(`guess ${g.id} must be a non-negative finite number`);
    }
  }

  const withDiff = guesses.map((g, index) => ({
    g,
    index,
    difference: g.value - actual,
    absDifference: Math.abs(g.value - actual),
  }));

  withDiff.sort((a, b) => a.absDifference - b.absDifference || a.index - b.index);

  const scored: ScoredGuess[] = [];
  let placement = 0;
  withDiff.forEach((item, i) => {
    const prev = withDiff[i - 1];
    if (!prev || prev.absDifference !== item.absDifference) {
      placement = i + 1;
    }
    const exact = item.absDifference === 0;
    const points = exact
      ? config.exactPoints
      : (config.placementPoints[placement - 1] ?? 0);
    scored.push({
      id: item.g.id,
      participantId: item.g.participantId,
      guess: item.g.value,
      actual,
      difference: item.difference,
      absDifference: item.absDifference,
      placement,
      exact,
      points,
    });
  });
  return scored;
}

/** Sum points per participant across many scored rounds. */
export function totalPoints(rounds: ScoredGuess[][]): Map<string, number> {
  const totals = new Map<string, number>();
  for (const round of rounds) {
    for (const s of round) {
      totals.set(s.participantId, (totals.get(s.participantId) ?? 0) + s.points);
    }
  }
  return totals;
}
