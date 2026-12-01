import { DEFAULT_SCORING, type Guess, type ScoredGuess, type ScoringConfig } from "./types";

/** A guess paired with the actual value it is judged against. */
export interface JudgedGuess extends Guess {
  actual: number;
}

function assertNonNegative(label: string, n: number): void {
  if (!Number.isFinite(n) || n < 0) {
    throw new RangeError(`${label} must be a non-negative finite number`);
  }
}

/**
 * Score guesses where each one has its own actual value (each participant
 * picked a different cricketer). Everyone is ranked together by absolute
 * difference.
 *
 * - Closest guesses rank first; ties share a placement (1, 1, 3, ...).
 * - A guess equal to its actual value earns `exactPoints` instead of the
 *   placement points.
 * - Otherwise points come from `placementPoints[placement - 1]` (0 if absent).
 *
 * Results are returned in placement order, then in input order for ties.
 */
export function scoreJudged(
  guesses: JudgedGuess[],
  config: ScoringConfig = DEFAULT_SCORING,
): ScoredGuess[] {
  for (const g of guesses) {
    assertNonNegative(`guess ${g.id}`, g.value);
    assertNonNegative(`actual for ${g.id}`, g.actual);
  }

  const withDiff = guesses.map((g, index) => ({
    g,
    index,
    difference: g.value - g.actual,
    absDifference: Math.abs(g.value - g.actual),
  }));
  withDiff.sort((a, b) => a.absDifference - b.absDifference || a.index - b.index);

  const scored: ScoredGuess[] = [];
  let placement = 0;
  withDiff.forEach((item, i) => {
    const prev = withDiff[i - 1];
    if (!prev || prev.absDifference !== item.absDifference) placement = i + 1;
    const exact = item.absDifference === 0;
    scored.push({
      id: item.g.id,
      participantId: item.g.participantId,
      guess: item.g.value,
      actual: item.g.actual,
      difference: item.difference,
      absDifference: item.absDifference,
      placement,
      exact,
      points: exact ? config.exactPoints : (config.placementPoints[placement - 1] ?? 0),
    });
  });
  return scored;
}

/** Score guesses that all target the same actual value. */
export function scoreRound(
  guesses: Guess[],
  actual: number,
  config: ScoringConfig = DEFAULT_SCORING,
): ScoredGuess[] {
  assertNonNegative("actual", actual);
  return scoreJudged(
    guesses.map((g) => ({ ...g, actual })),
    config,
  );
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
