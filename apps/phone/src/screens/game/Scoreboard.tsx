import { Trophy } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { PlayerMark } from "@/table/PlayerMark";
import { scoreboard } from "@/game/rules";
import type { Game } from "@/game/types";
import { plural, seat } from "./shared";

export function Scoreboard({ g }: { g: Game }) {
  const sb = scoreboard(g);
  const top = sb[0]?.wins ?? 0;
  return (
    <section className="bg-card flex flex-col gap-1 rounded-xl px-4 py-3">
      <h2 className="font-tall text-2xl leading-none font-extrabold uppercase">Round wins</h2>
      <ul className="flex flex-col">
        {sb.map((s, i) => (
          <li key={s.pid}>
            {i > 0 && <Separator />}
            <div className="flex items-center gap-3 py-2.5">
              <PlayerMark index={seat(g, s.pid)} className="h-6" />
              <span className="min-w-0 flex-1 truncate">{s.name}</span>
              {top > 0 && s.wins === top && <Trophy className="text-primary size-4" aria-label="leading" />}
              <span className="font-tall text-3xl leading-none font-extrabold tabular-nums" aria-label={plural(s.wins, "win")}>{s.wins}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
