import { Trophy } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { scoreboard } from "@/game/rules";
import type { Game } from "@/game/types";
import { plural, seat } from "./shared";

export function Scoreboard({ g }: { g: Game }) {
  const sb = scoreboard(g);
  const top = sb[0]?.wins ?? 0;
  return (
    <section className="flex flex-col gap-1 px-1">
      <h2 className="font-display text-lg font-bold">Round wins</h2>
      <ul className="flex flex-col">
        {sb.map((s, i) => (
          <li key={s.pid}>
            {i > 0 && <Separator />}
            <div className="flex items-center gap-3 py-2.5">
              <PlayerAvatar name={s.name} index={seat(g, s.pid)} className="size-7" />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {top > 0 && s.wins === top && <Trophy className="text-primary size-4" aria-label="leading" />}
              <span className="font-display text-lg font-bold tabular-nums" aria-label={plural(s.wins, "win")}>{s.wins}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
