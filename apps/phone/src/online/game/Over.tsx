import { cn } from "@/lib/utils";
import { useLight } from "@/table/light";
import type { RoomView } from "@cricket/shared";
import type { ScreenProps } from "../types";
import { PlayerMark } from "@/table/PlayerMark";
import { HostBar, nameOf } from "./Reveal";
import { Scores } from "./Scores";

/** Names as a list: "A", "A and B", "A, B and C". */
function listNames(names: string[]): string {
  if (names.length < 2) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** The headline for the game: who took it, who shared it, or nobody. */
export function overHeadline(room: RoomView): string {
  const names = room.winners.map((id) => (id === room.you ? "You" : nameOf(room, id)));
  if (names.length === 0) return "Nobody won a round.";
  if (names.length === 1) return names[0] === "You" ? "You take the game." : `${names[0]} takes the game.`;
  return `${listNames(names)} share it.`;
}

/** The end of the game: the poster headline, the final scores, and a rematch for the host. */
export function Over({ link, room }: ScreenProps) {
  useLight(1);
  const headline = overHeadline(room);
  // A long name would be cut mid-word at full size.
  const long = headline.split(" ").some((w) => w.length > 9);
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex items-stretch gap-4 pt-6">
        {room.winners.length > 0 && (
          <div className="flex w-2 shrink-0 flex-col gap-1" aria-hidden>
            {room.winners.map((id) => (
              <PlayerMark key={id} index={room.players.findIndex((p) => p.id === id)} className="h-auto w-2 flex-1" />
            ))}
          </div>
        )}
        <h2 className={cn("font-tall min-w-0 leading-[0.9] font-extrabold uppercase break-words", long ? "text-5xl" : "text-6xl")}>{headline}</h2>
      </div>

      <Scores room={room} />

      <HostBar room={room} link={link} label="Play again" msg={{ t: "rematch" }} />
    </div>
  );
}
