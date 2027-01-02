import { Button } from "@/components/ui/button";
import { usePlayers } from "@/game/usePlayers";
import { ResultCard } from "@/screens/game/ResultCard";
import type { RoomView } from "@cricket/shared";
import type { ScreenProps } from "../types";
import { toGame, toRound, toRows } from "./adapt";
import { Scores } from "./Scores";

export const nameOf = (room: RoomView, pid: string) => room.players.find((p) => p.id === pid)?.name ?? "?";

/** The finished round, on the same card as the one-phone game: the race to the flag, then everyone's picks. */
export function Reveal({ link, room }: ScreenProps) {
  const players = usePlayers();
  const r = room.round;
  if (!r) return null;
  return (
    <div className="flex flex-col gap-5 pb-8">
      {/* Keyed by round, so the race runs once per reveal and not on every update from the server. */}
      <ResultCard key={`${room.gameId}:${r.no}`} g={toGame(room)} r={toRound(r)} rows={toRows(room, r)} of={room.settings.rounds}
        db={players.status === "ready" ? players.db : null} latest />
      {room.host === room.you ? (
        <Button size="lg" className="h-14 rounded-none text-lg" disabled={link.status !== "open"} onClick={() => link.send({ t: "next" })}>
          {r.no >= room.settings.rounds ? "See final scores" : "Next round"}
        </Button>
      ) : (
        <p role="status" className="text-muted-foreground text-center">Waiting for {nameOf(room, room.host)}</p>
      )}
      <Scores room={room} />
    </div>
  );
}
