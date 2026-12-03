export type StatType = "runs" | "wickets";

export interface Guess {
  /** Identifies the guess (usually a selection id). */
  id: string;
  participantId: string;
  value: number;
}

export interface ScoringConfig {
  /** Points for a guess equal to the actual value. */
  exactPoints: number;
  /** Points by placement; index 0 is first place (closest). */
  placementPoints: number[];
}

export const DEFAULT_SCORING: ScoringConfig = {
  exactPoints: 10,
  placementPoints: [5, 3, 1],
};

export interface ScoredGuess {
  id: string;
  participantId: string;
  guess: number;
  actual: number;
  difference: number;
  absDifference: number;
  /** Competition ranking: ties share a placement (1, 1, 3, ...). */
  placement: number;
  exact: boolean;
  points: number;
}
