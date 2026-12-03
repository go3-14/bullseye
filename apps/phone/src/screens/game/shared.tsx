import { METRICS } from "@/game/metrics";
import type { Game, Round, SavedState } from "@/game/types";

export type Commit = (change: (s: SavedState) => void) => void;

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** A player's position in the game, which picks their colour. */
export const seat = (g: Game, pid: string) => g.players.findIndex((p) => p.id === pid);

export function RoundHeader({ r }: { r: Round }) {
  return (
    <div className="flex items-end justify-between gap-4">
      <div>
        <p className="text-muted-foreground text-sm">Round {r.no}</p>
        <p className="font-medium">{METRICS[r.stat].label}</p>
      </div>
      <p className="text-right">
        <span className="text-muted-foreground block text-sm">Target</span>
        <span className="font-display text-primary block text-4xl leading-none font-extrabold tracking-tight tabular-nums">{METRICS[r.stat].format(r.target)}</span>
      </p>
    </div>
  );
}
