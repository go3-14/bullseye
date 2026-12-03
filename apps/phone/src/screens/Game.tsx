import { useState } from "react";
import { Check, ChevronDown, Pencil, Search, Shuffle, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AppBar } from "@/components/AppBar";
import { cn } from "@/lib/utils";
import { search, sourceLabel, type Cricketer, type PlayerDb } from "@/game/data";
import type { PlayersState } from "@/game/usePlayers";
import {
  STAT, fmt, isFull, lastRound, needsTotals, nextOpenAfter, pickValue, pickerFor, pname, randomTarget,
  results, scoreboard, slots, startRound, sum, takenIn, toInt,
} from "@/game/rules";
import type { Game, Round, SavedState, Stat } from "@/game/types";

type Commit = (change: (s: SavedState) => void) => void;

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function GameScreen({ g, players, commit, onHome }: { g: Game; players: PlayersState; commit: Commit; onHome: () => void }) {
  const r = lastRound(g);
  const db = players.status === "ready" ? players.db : null;
  const past = g.rounds.filter((x) => x.status === "done" && x !== r).reverse();
  return (
    <>
      <AppBar title={g.name} onBack={onHome} backLabel="All games"
        right={<Badge variant="secondary" className="mr-2 shrink-0">{g.n} each</Badge>} />
      <div className="flex flex-col gap-4">
        {r?.status === "picking" ? (
          <Picking g={g} r={r} players={players} commit={commit} />
        ) : r?.status === "totals" ? (
          <>
            <TotalsForm g={g} r={r} commit={commit} />
            <PicksCard g={g} r={r} />
          </>
        ) : (
          <>
            {r && <ResultCard g={g} r={r} db={db} commit={commit} latest />}
            <RoundSetup g={g} commit={commit} />
          </>
        )}
        <Scoreboard g={g} />
        {past.length > 0 && (
          <>
            <h2 className="text-muted-foreground mt-2 text-xs font-medium tracking-wider uppercase">Earlier rounds</h2>
            {past.map((x) => <ResultCard key={x.no} g={g} r={x} db={db} commit={commit} />)}
          </>
        )}
        <p className="text-muted-foreground px-1 pb-6 text-xs leading-relaxed">
          Each total shows where it came from. “Wikipedia” figures come from Wikipedia's per-country player lists and can lag a match or two for
          active players. “Checked” means a retired great's final figures were checked against published sources. Totals marked ≈ come from
          Cricsheet ball-by-ball data{db?.cutoff ? ` up to ${db.cutoff}` : ""} and can be short. Tap the pencil to correct any total.
        </p>
      </div>
    </>
  );
}

function RoundHeader({ r }: { r: Round }) {
  return (
    <div className="text-muted-foreground flex items-center gap-2 text-sm">
      <span>Round {r.no}</span>
      <span aria-hidden>·</span>
      <span>{STAT[r.stat]}</span>
      <Badge variant="outline" className="ml-auto text-sm tabular-nums">Target {fmt(r.target)}</Badge>
    </div>
  );
}

function RoundSetup({ g, commit }: { g: Game; commit: Commit }) {
  const [stat, setStat] = useState<Stat>("runs");
  const [target, setTarget] = useState("");
  const start = () => {
    const t = toInt(target);
    if (!t) return void toast.error("Set a target first.");
    commit(() => void startRound(g, stat, t));
  };
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-4">
        <CardTitle>Round {g.rounds.length + 1}</CardTitle>
        <CardDescription>Everyone picks {plural(g.n, "cricketer")}, in any order.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4">
        <Tabs value={stat} onValueChange={(v) => { setStat(v as Stat); setTarget(""); }}>
          <TabsList className="h-11 w-full">
            <TabsTrigger value="runs" className="text-base">Runs</TabsTrigger>
            <TabsTrigger value="wickets" className="text-base">Wickets</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="grid gap-2">
          <Label htmlFor="target">Target {stat}</Label>
          <div className="flex gap-2">
            <Input id="target" className="h-11 text-base tabular-nums" inputMode="numeric" value={target}
              placeholder={stat === "runs" ? "e.g. 20000" : "e.g. 800"} onChange={(e) => setTarget(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") start(); }} />
            <Button variant="outline" className="h-11" onClick={() => setTarget(String(randomTarget(stat, g.n)))}>
              <Shuffle /> Random
            </Button>
          </div>
        </div>
        <Button size="lg" className="h-12 text-base" onClick={start}>Start round</Button>
      </CardContent>
    </Card>
  );
}

function Picking({ g, r, players, commit }: { g: Game; r: Round; players: PlayersState; commit: Commit }) {
  const [selected, setSelected] = useState<string | null>(r.order[0] ?? null);
  const [q, setQ] = useState("");
  const pid = pickerFor(g, r, selected);
  const taken = takenIn(g);
  const db = players.status === "ready" ? players.db : null;
  const hits = db ? search(db, q, r.stat) : [];

  const pick = (row: Cricketer | null) => {
    if (!pid) return;
    const name = row ? row.name : q.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!name) return;
    const by = taken.get(name.toLowerCase());
    if (by) return void toast.error(`${name} was already picked by ${pname(g, by)}.`);
    commit(() => {
      slots(r, pid).push(row
        ? { name, total: sum(row[r.stat]!), parts: row[r.stat]!, src: row.src[r.stat], asof: row.asof, legal: row.legal }
        : { name, manual: true, total: null });
    });
    // Stay on this player until their slots are full, then move to the next player who still needs picks.
    setSelected(slots(r, pid).length < g.n ? pid : nextOpenAfter(g, r, pid));
    setQ("");
    toast.success(`${name} added for ${pname(g, pid)}`, { duration: 1500 });
  };

  return (
    <>
      <Card className="gap-4 py-5">
        <CardContent className="flex flex-col gap-4 px-4">
          <RoundHeader r={r} />
          <div className="grid gap-2">
            <Label>Picking for</Label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Picking for">
              {r.order.map((p) => {
                const k = slots(r, p).length, full = k >= g.n, on = p === pid;
                return (
                  <Button key={p} variant={on ? "default" : "outline"} aria-pressed={on} disabled={full}
                    className={cn("h-11 rounded-full px-4", full && "opacity-60")} onClick={() => setSelected(p)}>
                    {pname(g, p)}
                    <span className={cn("tabular-nums", on ? "opacity-80" : "text-muted-foreground")}>{k}/{g.n}</span>
                    {full && <Check />}
                  </Button>
                );
              })}
            </div>
          </div>
          {!pid ? (
            <>
              <p className="text-sm">Everyone has {plural(g.n, "cricketer")}. Swap any with ×, or reveal.</p>
              <Button size="lg" className="h-12 text-base" onClick={() => {
                if (!isFull(g, r)) return void toast.error(`Everyone needs ${plural(g.n, "cricketer")} first.`);
                commit(() => { r.status = needsTotals(r).length ? "totals" : "done"; });
              }}>
                <Trophy /> Reveal results
              </Button>
            </>
          ) : (
            <>
              <Separator />
              <p className="text-2xl font-semibold tracking-tight">Pick for {pname(g, pid)}</p>
              <div className="relative">
                <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                <Input aria-label="Search" className="h-11 pl-9 text-base" value={q} placeholder="Name, e.g. Virat or Kohli"
                  autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
              </div>
              {players.status === "failed" && (
                <p className="border-warn text-warn rounded-lg border px-3 py-2 text-sm">
                  Couldn't load the player list. Type any name and add it; you'll enter totals at the end.
                </p>
              )}
              {players.status === "loading" && <p className="text-muted-foreground text-sm">Loading players…</p>}
              {hits.length > 0 && (
                <ul className="-mx-1 flex flex-col">
                  {hits.map((x) => {
                    const by = taken.get(x.lower) ?? (x.aliasLower ? taken.get(x.aliasLower) : undefined);
                    return (
                      <li key={x.name} className="flex items-center gap-3 rounded-lg px-1 py-2">
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{x.name}</div>
                          {x.legal && x.legal !== x.name ? (
                            <div className="text-muted-foreground truncate text-sm">{x.legal}</div>
                          ) : x.alias && x.alias !== x.name ? (
                            <div className="text-muted-foreground truncate text-sm">{x.alias}</div>
                          ) : null}
                          {by && <Badge variant="outline" className="border-warn text-warn mt-1">Taken by {pname(g, by)}</Badge>}
                        </div>
                        <Button className="h-11 px-5" disabled={!!by} onClick={() => pick(x)} aria-label={`Pick ${x.name}`}>Pick</Button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {/* A hand-typed cricketer only when the list has nothing, so a listed player can't be added twice under another spelling. */}
              {q.trim().length >= 2 && !hits.length && players.status !== "loading" && (
                <div className="grid gap-1">
                  <Button variant="outline" className="h-11" onClick={() => pick(null)}>Add “{q.trim()}” yourself</Button>
                  <p className="text-muted-foreground text-xs">Not in the list? Add them and type their total before the results.</p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
      <PicksCard g={g} r={r} onRemove={(p, i) => { commit(() => { slots(r, p).splice(i, 1); r.status = "picking"; }); setSelected(p); }} />
    </>
  );
}

function PicksCard({ g, r, onRemove }: { g: Game; r: Round; onRemove?: (pid: string, i: number) => void }) {
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-4"><CardTitle>Picks</CardTitle></CardHeader>
      <CardContent className="flex flex-col px-4">
        {r.order.map((pid, idx) => {
          const mine = slots(r, pid);
          return (
            <div key={pid} className={cn("py-3", idx > 0 && "border-t")}>
              <div className="mb-2 flex items-center justify-between">
                <span className="font-medium">{pname(g, pid)}</span>
                <span className="text-muted-foreground text-sm tabular-nums">{mine.length}/{g.n}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {mine.map((pk, i) => (
                  <Badge key={pk.name} variant="secondary" className={cn("h-9 rounded-full text-sm", onRemove ? "gap-1 pr-1 pl-3" : "px-3")}>
                    {pk.name}
                    {onRemove && (
                      <button className="hover:bg-background/60 relative grid size-7 place-items-center rounded-full after:absolute after:-inset-2" aria-label={`Remove ${pk.name}`} onClick={() => onRemove(pid, i)}>
                        <X className="size-3.5" />
                      </button>
                    )}
                  </Badge>
                ))}
                {Array.from({ length: Math.max(0, g.n - mine.length) }, (_, i) => (
                  <span key={`e${i}`} className="text-muted-foreground inline-flex h-9 items-center rounded-full border border-dashed px-3 text-sm">empty</span>
                ))}
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function TotalsForm({ g, r, commit }: { g: Game; r: Round; commit: Commit }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const need = needsTotals(r);
  const submit = () => {
    for (const p of need) if (toInt(vals[p.name]) == null) return void toast.error(`Enter a total for ${p.name}.`);
    commit(() => { for (const p of need) p.total = toInt(vals[p.name]); r.status = "done"; });
  };
  return (
    <Card className="gap-4 py-5">
      <CardHeader className="px-4">
        <CardTitle>Enter the missing totals</CardTitle>
        <CardDescription>These were added by hand. Look up each career {r.stat} total (Test + ODI + T20I).</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-4">
        {need.map((p) => (
          <div key={p.name} className="grid gap-2">
            <Label htmlFor={`m-${p.name}`}>{p.name}</Label>
            <Input id={`m-${p.name}`} className="h-11 text-base" inputMode="numeric" value={vals[p.name] ?? ""}
              onChange={(e) => setVals({ ...vals, [p.name]: e.target.value })} />
          </div>
        ))}
        <Button size="lg" className="h-12 text-base" onClick={submit}>Show results</Button>
        <Button variant="outline" className="h-11" onClick={() => commit(() => { r.status = "picking"; })}>Back to picks</Button>
      </CardContent>
    </Card>
  );
}

function ResultCard({ g, r, db, commit, latest }: { g: Game; r: Round; db: PlayerDb | null; commit: Commit; latest?: boolean }) {
  const rows = results(g, r);
  const winners = rows.filter((x) => x.win).map((x) => x.name);
  const [open, setOpen] = useState<Set<string>>(() => new Set(latest ? rows.map((x) => x.pid) : []));
  const [editing, setEditing] = useState<string | null>(null);
  const [editVal, setEditVal] = useState("");
  const toggle = (pid: string) => { const s = new Set(open); if (s.has(pid)) s.delete(pid); else s.add(pid); setOpen(s); };
  const save = (pid: string, i: number) => {
    const v = toInt(editVal);
    if (v == null) return void toast.error("Enter a whole number.");
    commit(() => { r.picks[pid]![i]!.fix = v; });
    setEditing(null);
  };

  return (
    <Card className={cn("gap-3 py-5", latest && "border-win/40")}>
      <CardContent className="flex flex-col gap-3 px-4">
        <RoundHeader r={r} />
        <p className="text-win flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Trophy className="size-5 shrink-0" />
          {winners.length > 1 ? `Tie: ${winners.join(" & ")}` : `${winners[0]} wins`}
        </p>
        <div className="flex flex-col">
          {rows.map((x, idx) => (
            <div key={x.pid} className={cn(idx > 0 && "border-t")}>
              <button className="flex min-h-12 w-full items-center gap-2 py-2 text-left" aria-expanded={open.has(x.pid)} onClick={() => toggle(x.pid)}>
                <span className={cn("flex-1 font-medium", x.win && "text-win")}>{x.name}</span>
                <span className="font-semibold tabular-nums">{fmt(x.total)}</span>
                <span className="text-muted-foreground w-24 text-right text-sm tabular-nums">
                  {x.diff === 0 ? "exact!" : `${fmt(x.abs)} ${x.diff > 0 ? "over" : "under"}`}
                </span>
                <ChevronDown className={cn("text-muted-foreground size-4 transition-transform", open.has(x.pid) && "rotate-180")} />
              </button>
              {open.has(x.pid) && (
                <ul className="bg-muted/50 mb-3 flex flex-col rounded-lg px-3">
                  {x.picks.map((p, i) => {
                    const key = `${x.pid}:${i}`, val = pickValue(p);
                    return (
                      <li key={p.name} className={cn("py-2.5", i > 0 && "border-t")}>
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium">{p.name}</div>
                            {p.legal && p.legal !== p.name && <div className="text-muted-foreground truncate text-xs">{p.legal}</div>}
                          </div>
                          <span className="text-sm font-semibold tabular-nums">
                            {val == null ? "?" : fmt(val)}
                            <span className="text-muted-foreground font-normal">{p.fix != null ? " (fixed)" : p.manual ? " (entered)" : p.src === "a" ? " ≈" : ""}</span>
                          </span>
                          {editing !== key && (
                            <Button variant="ghost" size="icon" className="text-muted-foreground -mr-2 size-11" aria-label={`Fix ${p.name}`}
                              onClick={() => { setEditing(key); setEditVal(val == null ? "" : String(val)); }}>
                              <Pencil />
                            </Button>
                          )}
                        </div>
                        {p.parts && p.fix == null && (
                          <div className="text-muted-foreground mt-1 text-xs tabular-nums">
                            Test {fmt(p.parts[0])} · ODI {fmt(p.parts[1])} · T20I {fmt(p.parts[2])}
                            {sourceLabel(p.src, p.asof, db) && ` · ${sourceLabel(p.src, p.asof, db)}`}
                          </div>
                        )}
                        {editing === key && (
                          <div className="mt-2 flex gap-2">
                            <Input aria-label={`Corrected total for ${p.name}`} className="h-11 text-base" inputMode="numeric" autoFocus value={editVal}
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

function Scoreboard({ g }: { g: Game }) {
  const sb = scoreboard(g);
  const top = sb[0]?.wins ?? 0;
  return (
    <Card className="gap-3 py-5">
      <CardHeader className="px-4"><CardTitle>Round wins</CardTitle></CardHeader>
      <CardContent className="px-4">
        <table className="w-full text-sm">
          <tbody>
            {sb.map((s, i) => (
              <tr key={s.pid} className={cn(i > 0 && "border-t")}>
                <td className="py-2.5">
                  <span className="inline-flex items-center gap-1.5">
                    {s.name}
                    {top > 0 && s.wins === top && <Trophy className="text-win size-3.5" aria-label="leading" />}
                  </span>
                </td>
                <td className="py-2.5 text-right text-base font-semibold tabular-nums">{s.wins}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
