import { useEffect, useState } from "react";
import { ChevronDown, Pencil } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sourceLabel, type PlayerDb } from "@/game/data";
import { posterAt } from "@/game/mdblist";
import { METRICS, kindOf, parseScore } from "@/game/metrics";
import { fmt, pickKey, pickValue, results, type ResultRow } from "@/game/rules";
import type { Game, Round } from "@/game/types";
import { PlayerMark } from "@/table/PlayerMark";
import { cn } from "@/lib/utils";
import { Poster } from "./FilmPreview";
import { LetterboxdLink } from "./LetterboxdLink";
import { winnerHeadline } from "./labels";
import { seat, type Commit } from "./shared";
import { TargetLine } from "./TargetLine";

/** A finished round. Online games pass the server's `rows` and no `commit`: the server decides, so totals can't be fixed. */
export function ResultCard({ g, r, db, commit, latest, rows = results(g, r), of }: {
  g: Game; r: Round; db: PlayerDb | null; commit?: Commit; latest?: boolean; rows?: ResultRow[]; of?: number;
}) {
  const metric = METRICS[r.stat];
  const winners = rows.filter((x) => x.win);
  const [open, setOpen] = useState<Set<string>>(() => new Set(latest ? winners.map((x) => x.pid) : []));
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
  const names = winners.map((x) => x.name);
  const headline = latest
    ? winnerHeadline(names)
    : names.length > 1 ? `Tie: ${names.join(" and ")}` : names.length ? `${names[0]} wins` : "Nobody won this round";

  return (
    <section className="bg-card flex flex-col overflow-hidden rounded-xl">
      {latest ? (
        <div className="flex flex-col gap-3 px-4 pt-4 pb-3">
          <p className="text-sm font-semibold">Round {r.no}{of ? ` of ${of}` : ""} · Target {metric.format(r.target)} {metric.label}</p>
          <h2 className="font-tall text-5xl leading-[0.9] font-extrabold break-words uppercase">{headline}</h2>
          <div className="flex h-2 overflow-hidden rounded-full" aria-hidden>
            {winners.length ? winners.map((x) => <span key={x.pid} className={cn("flex-1", BAR[seat(g, x.pid) % BAR.length])} />) : <span className="bg-border flex-1" />}
          </div>
          <TargetLine g={g} rows={rows} run={latest} />
        </div>
      ) : (
        <div className="bg-secondary flex items-center gap-3 px-4 py-2.5">
          <p className="font-tall min-w-0 text-xl leading-none font-bold break-words uppercase">{headline}</p>
          <p className="text-muted-foreground ml-auto shrink-0 text-sm">Round {r.no} · {metric.label} {metric.format(r.target)}</p>
        </div>
      )}
      <div className="flex flex-col px-4 pb-3">
        {rows.map((x) => (
          <div key={x.pid}>
            <div className="border-t" />
            <button type="button" className="focus-visible:ring-ring/50 flex min-h-14 w-full items-center gap-3 py-2 text-left outline-none focus-visible:ring-[3px]"
              aria-expanded={open.has(x.pid)} onClick={() => toggle(x.pid)}>
              <PlayerMark index={seat(g, x.pid)} className="h-9" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{x.name}{x.win && <span className="sr-only">, winner</span>}</span>
                <span className="text-muted-foreground block text-sm tabular-nums">
                  {x.diff === 0 ? "Exactly on target" : `${metric.format(x.abs)} ${x.diff > 0 ? "over" : "under"}`}
                </span>
              </span>
              <span className={cn("font-tall text-3xl leading-none font-extrabold tabular-nums", x.win && "text-win")}>{metric.format(x.total)}</span>
              <ChevronDown className={cn("text-muted-foreground size-4 shrink-0 transition-transform", open.has(x.pid) && "rotate-180")} />
            </button>
            {open.has(x.pid) && (
              <ul className="bg-muted mb-3 flex flex-col divide-y rounded-xl px-3">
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
                          <Button variant="ghost" size="icon" className="text-muted-foreground -mr-2 size-11 rounded-xl" aria-label={`Fix ${p.name}`}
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
    </section>
  );
}

/** Player colours, in seat order, for the winner's bar (the same as PlayerMark's). */
const BAR = ["bg-player-1", "bg-player-2", "bg-player-3", "bg-player-4", "bg-player-5", "bg-player-6", "bg-player-7", "bg-player-8"];
