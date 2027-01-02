import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { sourceLabel } from "@/game/data";
import { usePlayers } from "@/game/usePlayers";
import { METRICS, fmt } from "@/game/metrics";
import type { CricketStat, PickView, ResultView, RoomView } from "@cricket/shared";
import { cn } from "@/lib/utils";
import type { ScreenProps } from "../types";

/** A player's name from the room, or a dash if they have left the list. */
export const nameOf = (room: RoomView, pid: string) => room.players.find((p) => p.id === pid)?.name ?? "?";

/** Where a total sits against the target: "4 over", "12 under" or on target. */
export function offBy(stat: CricketStat, diff: number): string {
  if (diff === 0) return "Exactly on target";
  return `${METRICS[stat].format(Math.abs(diff))} ${diff > 0 ? "over" : "under"}`;
}

/** The headline for the round: who won, a tie, or nobody. */
export function roundHeadline(room: RoomView, results: ResultView[]): string {
  const names = results.filter((x) => x.win).map((x) => nameOf(room, x.pid));
  if (names.length === 0) return "Nobody won this round";
  if (names.length === 1) return `${names[0]} wins`;
  return `Tie: ${names.join(" and ")}`;
}

/** A pick's parts as the Test, ODI and T20I totals, once revealed. */
export function partsLine(p: PickView): string | null {
  if (!p.parts) return null;
  return `Test ${fmt(p.parts[0])}, ODI ${fmt(p.parts[1])}, T20I ${fmt(p.parts[2])}`;
}

/** Results of the round as they are on the reveal: the ranked rows, then anyone who picked nothing. */
function rowsFor(room: RoomView, round: NonNullable<RoomView["round"]>) {
  const ranked = round.results ?? [];
  const unranked = round.order.filter((pid) => !ranked.some((x) => x.pid === pid));
  return { ranked, unranked };
}

/** Closest first, with the winner starred and each pick's total, parts and source. Shown once the round is revealed. */
export function Reveal({ link, room }: ScreenProps) {
  const round = room.round;
  const players = usePlayers();
  if (!round) return null;
  const metric = METRICS[round.stat];
  const { ranked, unranked } = rowsFor(room, round);
  const isHost = room.host === room.you;
  const host = nameOf(room, room.host);
  const lastRound = round.no >= room.settings.rounds;
  const playerDb = players.status === "ready" ? players.db : null;

  const row = (pid: string, result?: ResultView) => {
    const picks = round.picks[pid] ?? [];
    const name = nameOf(room, pid);
    const seat = room.players.findIndex((p) => p.id === pid);
    return (
      <li key={pid} className="flex flex-col gap-2 py-3">
        <div className="flex items-center gap-3">
          <PlayerAvatar name={name} index={seat} className={cn(result?.win && "ring-win ring-3")} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-medium">
              {result?.win && <span aria-hidden className="text-win mr-1">★</span>}
              {name}
              {result?.win && <span className="sr-only">, winner</span>}
            </p>
            <p className="text-muted-foreground text-sm tabular-nums">
              {result && offBy(round.stat, result.diff)}
            </p>
          </div>
          {result && <p className="font-arcade text-lg tabular-nums">{metric.format(result.total)}</p>}
        </div>
        {picks.length === 0 ? (
          <p className="text-muted-foreground bg-muted px-3 py-2 text-sm">No picks</p>
        ) : (
          <ul className="bg-muted flex flex-col divide-y px-3">
            {picks.map((p, i) => {
              const source = sourceLabel(p.src, p.asof, playerDb);
              const parts = partsLine(p);
              return (
                <li key={`${p.name}:${i}`} className="py-2 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate">{p.name}</span>
                    <span className="font-arcade shrink-0 tabular-nums">{p.total != null ? metric.format(p.total) : "-"}</span>
                  </div>
                  {parts && <p className="text-muted-foreground text-xs tabular-nums">{parts}</p>}
                  {source && <p className="text-muted-foreground text-xs">{source}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="bg-card flex flex-col gap-3 border p-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-muted-foreground text-sm">Round {round.no} of {room.settings.rounds}</p>
            <p className="font-medium">{metric.label}</p>
          </div>
          <p className="text-right">
            <span className="text-muted-foreground block text-sm">Target</span>
            <span className="font-arcade text-win block text-3xl leading-none">{metric.format(round.target)}</span>
          </p>
        </div>
        <Separator />
        <p role="status" className="font-arcade text-win text-base uppercase leading-snug">
          <Trophy className="mr-2 inline size-5 align-text-bottom" aria-hidden />
          {roundHeadline(room, ranked)}
        </p>
      </div>

      <ol className="bg-card flex flex-col divide-y border px-4" aria-label="Results, closest first">
        {ranked.map((x) => row(x.pid, x))}
        {unranked.map((pid) => row(pid))}
      </ol>

      {isHost ? (
        <Button size="lg" className="h-14 rounded-none text-lg" disabled={link.status !== "open"}
          onClick={() => link.send({ t: "next" })}>
          {lastRound ? "See final scores" : "Next round"}
        </Button>
      ) : (
        <p className="text-muted-foreground text-center">Waiting for {host}</p>
      )}
    </div>
  );
}
