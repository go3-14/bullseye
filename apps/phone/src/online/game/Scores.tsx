import { Trophy } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { PlayerMark } from "@/table/PlayerMark";
import type { RoomView } from "@cricket/shared";

const STATUS: Record<RoomView["players"][number]["status"], string | null> = {
  on: null,
  dropped: "Dropped",
  away: "Away",
};

/** Round wins for everyone in the room, most first. Ties keep the order people joined in. */
export function Scores({ room }: { room: RoomView }) {
  const ranked = room.players
    .map((p, seat) => ({ ...p, seat }))
    .sort((a, b) => b.wins - a.wins || a.seat - b.seat);
  const top = ranked[0]?.wins ?? 0;
  return (
    <section aria-labelledby="scores-heading" className="bg-card flex flex-col gap-1 rounded-xl px-4 py-3">
      <h2 id="scores-heading" className="font-tall text-2xl leading-none font-extrabold uppercase">Round wins</h2>
      <ul className="flex flex-col">
        {ranked.map((p, i) => (
          <li key={p.id}>
            {i > 0 && <Separator />}
            <div className="flex items-center gap-3 py-2.5">
              <PlayerMark index={p.seat} className="h-6" />
              <span className="min-w-0 flex-1 truncate">{p.name}</span>
              {p.id === room.you && <span className="text-muted-foreground shrink-0 text-sm">(you)</span>}
              {STATUS[p.status] && <span className="text-warn shrink-0 text-sm">{STATUS[p.status]}</span>}
              {top > 0 && p.wins === top && <Trophy className="text-primary size-4 shrink-0" aria-label="leading" />}
              <span className="font-tall shrink-0 text-2xl leading-none font-extrabold tabular-nums" aria-label={`${p.wins} ${p.wins === 1 ? "win" : "wins"}`}>{p.wins}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
