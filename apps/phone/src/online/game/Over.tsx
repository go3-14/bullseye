import { Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RoomView } from "@cricket/shared";
import type { ScreenProps } from "../types";
import { Scores } from "./Scores";
import { nameOf } from "./Reveal";

/** The headline for the game: the winners, a tie, or nobody. */
export function overHeadline(room: RoomView): string {
  const names = room.winners.map((id) => nameOf(room, id));
  if (names.length === 0) return "Game over. Nobody won a round";
  if (names.length === 1) return `${names[0]} wins the game`;
  return `Tie: ${names.join(" and ")}`;
}

/** The end of the game: the winners, the final scores, and a rematch for the host. */
export function Over({ link, room }: ScreenProps) {
  const isHost = room.host === room.you;
  return (
    <div className="flex flex-col gap-4 pb-24">
      <div className="bg-win text-win-foreground flex items-center gap-3 px-4 py-5">
        <Trophy className="size-8 shrink-0" aria-hidden />
        <h2 className="font-arcade min-w-0 text-xl leading-snug break-words uppercase">{overHeadline(room)}</h2>
      </div>

      <Scores room={room} />

      {isHost ? (
        <Button size="lg" className="h-14 rounded-none text-lg" disabled={link.status !== "open"}
          onClick={() => link.send({ t: "rematch" })}>
          Play again
        </Button>
      ) : (
        <p className="text-muted-foreground text-center">Waiting for {nameOf(room, room.host)}</p>
      )}
    </div>
  );
}
