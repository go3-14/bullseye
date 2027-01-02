import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Chip } from "@/components/Chip";
import { PlayerMark } from "@/table/PlayerMark";
import { posterAt } from "@/game/mdblist";
import { pickKey, pname, slots } from "@/game/rules";
import type { Game, Round } from "@/game/types";
import { Poster } from "./FilmPreview";
import { seat } from "./shared";

export function PicksCard({ g, r, onRemove }: { g: Game; r: Round; onRemove?: (pid: string, i: number) => void }) {
  return (
    <Card className="bg-card gap-1 rounded-xl py-5">
      <CardHeader className="px-4"><CardTitle className="font-tall text-2xl leading-none font-extrabold uppercase">Picks so far</CardTitle></CardHeader>
      <CardContent className="flex flex-col px-4">
        {r.order.map((pid, idx) => {
          const mine = slots(r, pid);
          return (
            <div key={pid}>
              {idx > 0 && <Separator />}
              <div className="flex flex-col gap-2 py-3">
                <div className="flex items-center gap-2">
                  <PlayerMark index={seat(g, pid)} className="h-6" />
                  <span className="min-w-0 flex-1 truncate font-medium">{pname(g, pid)}</span>
                  <span className="text-muted-foreground text-sm tabular-nums">{mine.length} of {g.n}</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {mine.map((pk, i) => (
                    <Chip key={pickKey(pk)} label={pk.name} image={pk.poster ? <Poster src={posterAt(pk.poster, "w92")} title={pk.name} className="h-7 w-auto" /> : undefined} onRemove={onRemove && (() => onRemove(pid, i))}>{pk.name}</Chip>
                  ))}
                  {Array.from({ length: Math.max(0, g.n - mine.length) }, (_, i) => (
                    <span key={`e${i}`} className="border-input h-9 w-14 rounded-xl border border-dashed" aria-hidden />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
