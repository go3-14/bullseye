import type { Game, Round, SavedState } from "@/game/types";

export type Commit = (change: (s: SavedState) => void) => void;

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** Names the round's flip, so `armFlip` and the flip itself agree. */
export const roundFlipKey = (g: Game, r: Round) => `${g.id}:${r.no}`;

/** A player's position in the game, which picks their colour. */
export const seat = (g: Game, pid: string) => g.players.findIndex((p) => p.id === pid);
