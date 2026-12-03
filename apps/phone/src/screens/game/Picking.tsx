import { useState } from "react";
import { Check, Search, SearchX, Trophy, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { search, type Cricketer } from "@/game/data";
import { KINDS, kindOf } from "@/game/metrics";
import { isFull, needsTotals, nextOpenAfter, pickerFor, pname, slots, sum, takenIn } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { CricketStat, Game, Round } from "@/game/types";
import { PicksCard } from "./PicksCard";
import { RoundHeader, plural, seat, type Commit } from "./shared";

export function Picking({ g, r, players, commit }: { g: Game; r: Round; players: PlayersState; commit: Commit }) {
  const [selected, setSelected] = useState<string | null>(r.order[0] ?? null);
  const [q, setQ] = useState("");
  const pid = pickerFor(g, r, selected);
  const taken = takenIn(g);
  const db = players.status === "ready" ? players.db : null;
  const stat = r.stat as CricketStat;
  const hits = db ? search(db, q, stat) : [];
  const typed = q.trim();

  const pick = (row: Cricketer | null) => {
    if (!pid) return;
    const name = row ? row.name : typed.replace(/\s+/g, " ").slice(0, 40);
    if (!name) return;
    const by = taken.get(name.toLowerCase());
    if (by) return void toast.error(`${name} was already picked by ${pname(g, by)}.`);
    commit(() => {
      slots(r, pid).push(row
        ? { name, total: sum(row[stat]!), parts: row[stat]!, src: row.src[stat], asof: row.asof, legal: row.legal }
        : { name, manual: true, total: null });
    });
    // Stay on this player until their slots are full, then move to the next player who still needs picks.
    setSelected(slots(r, pid).length < g.n ? pid : nextOpenAfter(g, r, pid));
    setQ("");
    toast.success(`${name} added for ${pname(g, pid)}`, { duration: 1500 });
  };

  return (
    <>
      <RoundHeader r={r} />
      <ToggleGroup type="single" variant="outline" spacing={2} className="w-full flex-wrap" aria-label="Picking for"
        value={pid ?? ""} onValueChange={(v) => { if (v) setSelected(v); }}>
        {r.order.map((p) => {
          const k = slots(r, p).length, full = k >= g.n;
          return (
            <ToggleGroupItem key={p} value={p} disabled={full}
              className="bg-card data-[state=on]:border-primary data-[state=on]:ring-primary h-12 max-w-full gap-2 rounded-full pr-4 pl-2 data-[state=on]:ring-2">
              <PlayerAvatar name={pname(g, p)} index={seat(g, p)} />
              <span className="max-w-32 truncate">{pname(g, p)}</span>
              {full ? <Check aria-label="done" /> : <span className="text-muted-foreground tabular-nums">{k}/{g.n}</span>}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      {!pid ? (
        <div className="flex flex-col gap-3">
          <p>Everyone has {plural(g.n, KINDS[kindOf(g)].one)}. Remove one to swap it, or reveal.</p>
          <Button size="lg" className="h-12 rounded-full text-base" onClick={() => {
            if (!isFull(g, r)) return void toast.error(`Everyone needs ${plural(g.n, KINDS[kindOf(g)].one)} first.`);
            commit(() => { r.status = needsTotals(r).length ? "totals" : "done"; });
          }}>
            <Trophy data-icon="inline-start" /> Reveal results
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="font-display truncate text-2xl font-bold tracking-tight">Pick for {pname(g, pid)}</h2>
          <InputGroup className="bg-card h-12 rounded-full">
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput type="search" aria-label="Search cricketers" className="text-base md:text-base" value={q} placeholder="Try Virat or Kohli"
              autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setQ(e.target.value)} />
          </InputGroup>
          {players.status === "failed" && (
            <Alert>
              <WifiOff />
              <AlertDescription>The player list didn't load. Type any name and add it, then enter totals before the results.</AlertDescription>
            </Alert>
          )}
          {players.status === "loading" && (
            <div className="flex flex-col gap-2" role="status" aria-label="Loading players">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          )}
          {hits.length > 0 && (
            <ul className="bg-card flex flex-col divide-y overflow-hidden rounded-xl border">
              {hits.map((x) => {
                const by = taken.get(x.lower) ?? (x.aliasLower ? taken.get(x.aliasLower) : undefined);
                const also = x.legal && x.legal !== x.name ? x.legal : x.alias && x.alias !== x.name ? x.alias : null;
                return (
                  <li key={x.name} className="flex items-center gap-3 py-2 pr-2 pl-4">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{x.name}</div>
                      {also && <div className="text-muted-foreground truncate text-sm">{also}</div>}
                      {by && <Badge variant="outline" className="border-warn text-warn mt-1 max-w-full"><span className="truncate">Taken by {pname(g, by)}</span></Badge>}
                    </div>
                    <Button className="h-11 rounded-full px-5" disabled={!!by} onClick={() => pick(x)} aria-label={`Pick ${x.name}`}>Pick</Button>
                  </li>
                );
              })}
            </ul>
          )}
          {/* A hand-typed cricketer only when the list has nothing, so a listed player can't be added twice under another spelling. */}
          {typed.length >= 2 && !hits.length && players.status !== "loading" && (
            <Empty className="bg-card gap-4 border p-5 md:p-5">
              <EmptyHeader>
                <EmptyMedia variant="icon"><SearchX /></EmptyMedia>
                <EmptyTitle>No match in the list</EmptyTitle>
                <EmptyDescription>Add them yourself and type their total before the results.</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <Button variant="outline" className="h-11 max-w-full rounded-full" onClick={() => pick(null)}>
                  <span className="truncate">Add “{typed}”</span>
                </Button>
              </EmptyContent>
            </Empty>
          )}
        </div>
      )}
      <PicksCard g={g} r={r} onRemove={(p, i) => { commit(() => { slots(r, p).splice(i, 1); r.status = "picking"; }); setSelected(p); }} />
    </>
  );
}
