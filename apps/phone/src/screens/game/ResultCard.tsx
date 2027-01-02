import { useEffect, useState } from "react";
import { ChevronDown, Pencil, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { sourceLabel, type PlayerDb } from "@/game/data";
import { posterAt } from "@/game/mdblist";
import { METRICS, kindOf, parseScore } from "@/game/metrics";
import { fmt, pickKey, pickValue, results, type ResultRow } from "@/game/rules";
import type { Game, Round } from "@/game/types";
import { cn } from "@/lib/utils";
import { Poster } from "./FilmPreview";
import { LetterboxdLink } from "./LetterboxdLink";
import { RoundHeader, seat, type Commit } from "./shared";
import { TargetLine } from "./TargetLine";

/** A finished round. Online games pass the server's `rows` and no `commit`: the server decides, so totals can't be fixed. */
export function ResultCard({ g, r, db, commit, latest, rows = results(g, r), of }: {
  g: Game; r: Round; db: PlayerDb | null; commit?: Commit; latest?: boolean; rows?: ResultRow[]; of?: number;
}) {
  const metric = METRICS[r.stat];
  const winners = rows.filter((x) => x.win).map((x) => x.name);
  const [open, setOpen] = useState<Set<string>>(() => new Set(latest ? rows.filter((x) => x.win).map((x) => x.pid) : []));
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const toggle = (pid: string) => { const s = new Set(open); if (s.has(pid)) s.delete(pid); else s.add(pid); setOpen(s); };
  // A fresh result replaces the picking screen further down the page: bring it into view for the race.
  useEffect(() => { if (latest) window.scrollTo(0, 0); }, [latest]);
  const save = (pid: string, i: number) => {
    const v = parseScore(r.stat, editVal);
    if (v == null) return void toast.error(metric.max ? `Enter a number up to ${metric.format(metric.max)}.` : "Enter a whole number.");
    commit?.(() => { r.picks[pid]![i]!.fix = v; });
    setEditing(null);
  };

  return (
    <Card className="gap-4 overflow-hidden py-0">
      <div className={cn("flex items-center gap-3 px-4", latest ? "bg-win text-win-foreground py-5" : "bg-secondary py-3")}>
        <Trophy className={cn("shrink-0", latest ? "size-8" : "size-5")} />
        <p className={cn("font-arcade min-w-0 uppercase break-words", latest ? "text-xl leading-snug" : "text-sm leading-snug")}>
          {winners.length > 1 ? `Tie: ${winners.join(" and ")}` : winners.length ? `${winners[0]} wins` : "Nobody won this round"}
        </p>
      </div>
      <CardContent className="flex flex-col gap-3 px-4 pb-3">
        <RoundHeader r={r} of={of} />
        <TargetLine g={g} rows={rows} run={latest} />
        <div className="flex flex-col">
          {rows.map((x) => (
            <div key={x.pid}>
              <Separator />
              <button type="button" className="focus-visible:ring-ring/50 flex min-h-16 w-full items-center gap-3 rounded-none py-2 text-left outline-none focus-visible:ring-[3px]"
                aria-expanded={open.has(x.pid)} onClick={() => toggle(x.pid)}>
                <PlayerAvatar name={x.name} index={seat(g, x.pid)} className={cn(x.win && "ring-win ring-3")} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{x.name}{x.win && <span className="sr-only">, winner</span>}</span>
                  <span className="text-muted-foreground block text-sm tabular-nums">
                    {x.diff === 0 ? "Exactly on target" : `${metric.format(x.abs)} ${x.diff > 0 ? "over" : "under"}`}
                  </span>
                </span>
                <span className="font-arcade text-lg">{metric.format(x.total)}</span>
                <ChevronDown className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open.has(x.pid) && "rotate-180")} />
              </button>
              {open.has(x.pid) && (
                <ul className="bg-muted mb-3 flex flex-col divide-y rounded-none px-3">
                  {x.picks.length === 0 && <li className="text-muted-foreground py-2.5 text-sm">No picks</li>}
                  {x.picks.map((p, i) => {
                    const key = `${x.pid}:${i}`, val = pickValue(p);
                    const source = sourceLabel(p.src, p.asof, db);
                    return (
                      <li key={pickKey(p)} className="py-2.5">
                        <div className="flex items-center gap-2">
                          {p.poster && <Poster src={posterAt(p.poster, "w92")} title={p.name} className="w-10" />}
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium break-words">{p.name}</div>
                            {p.info && <div className="text-muted-foreground truncate text-xs">{p.info}</div>}
                            {p.legal && p.legal !== p.name && <div className="text-muted-foreground truncate text-xs">{p.legal}</div>}
                          </div>
                          <span className="text-sm font-semibold tabular-nums">
                            {val == null ? "?" : metric.format(val)}
                            <span className="text-muted-foreground font-normal">{p.fix != null ? " (fixed)" : p.manual ? " (entered)" : p.src === "a" ? " ≈" : ""}</span>
                          </span>
                          {commit && editing !== key && (
                            <Button variant="ghost" size="icon" className="text-muted-foreground -mr-2 size-11 rounded-none" aria-label={`Fix ${p.name}`}
                              onClick={() => { setEditing(key); setEditVal(val == null ? "" : metric.format(val).replaceAll(",", "")); }}>
                              <Pencil />
                            </Button>
                          )}
                        </div>
                        {p.fix == null && (p.parts || source) && (
                          <div className="text-muted-foreground mt-1 text-xs tabular-nums">
                            {p.parts && <span className="block">Test {fmt(p.parts[0])}, ODI {fmt(p.parts[1])}, T20I {fmt(p.parts[2])}</span>}
                            {source && <span className="block">Source: {source}</span>}
                          </div>
                        )}
                        {kindOf(g) === "movies" && <LetterboxdLink pick={p} />}
                        {editing === key && (
                          <div className="mt-2 flex gap-2">
                            <Input aria-label={`Corrected total for ${p.name}`} className="bg-card h-11" inputMode={metric.inputMode} autoFocus value={editVal}
                              onChange={(e) => setEditVal(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") save(x.pid, i); }} />
                            <Button className="h-11" onClick={() => save(x.pid, i)}>Save</Button>
                            <Button variant="ghost" className="h-11" onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
