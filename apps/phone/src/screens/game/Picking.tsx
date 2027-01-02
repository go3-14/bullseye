import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { posterAt } from "@/game/mdblist";
import { kindOf } from "@/game/metrics";
import { nextOpenAfter, pickKey, pickerFor, pname, slots, takenIn } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { CricketStat, Game, Pick, Round } from "@/game/types";
import { BigCard } from "@/table/BigCard";
import { PlayerMark } from "@/table/PlayerMark";
import { Rail } from "@/table/Rail";
import { TargetHeader } from "@/table/TargetHeader";
import { useLight } from "@/table/light";
import { cn } from "@/lib/utils";
import { CricketSearch } from "./CricketSearch";
import { MovieSearch } from "./MovieSearch";
import { PicksCard } from "./PicksCard";
import { Reveal } from "./Reveal";
import { slotHeading } from "./labels";
import { seat, type Commit } from "./shared";

/** How long a new card is seen on the table before the next player's slot comes up. */
const LAND_MS = 500;

export function Picking({ g, r, players, commit }: { g: Game; r: Round; players: PlayersState; commit: Commit }) {
  useLight(0.7);
  const [selected, setSelected] = useState<string | null>(r.order[0] ?? null);
  /** The player whose card has just landed, and who comes up after it. */
  const [landed, setLanded] = useState<{ pid: string; next: string | null } | null>(null);
  /** For screen readers; everyone else sees the card land. */
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  /** A player whose hand is full, opened to look at their cards or swap one. */
  const [viewing, setViewing] = useState<string | null>(null);
  const pid = pickerFor(g, r, selected);
  const shown = landed?.pid ?? viewing ?? pid;
  const taken = takenIn(g, r.stat);
  const takenBy = (key: string) => { const p = taken.get(key); return p ? pname(g, p) : undefined; };
  const kind = kindOf(g);

  useEffect(() => {
    if (!landed) return;
    const t = setTimeout(() => { setSelected(landed.next); setLanded(null); }, LAND_MS);
    return () => clearTimeout(t);
  }, [landed]);

  /** Give the current player a pick; false when someone already has it. */
  const pick = (p: Pick) => {
    if (!pid) return false;
    const by = takenBy(pickKey(p));
    if (by) { toast.error(`${p.name} was already picked by ${by}.`); return false; }
    commit(() => void slots(r, pid).push(p));
    // Stay on this player until their slots are full, then move to the next player who still needs picks.
    setLanded({ pid, next: slots(r, pid).length < g.n ? pid : nextOpenAfter(g, r, pid) });
    setSaid(`${p.name} added for ${pname(g, pid)}`);
    return true;
  };

  const swap = (p: string, i: number) => {
    commit(() => { slots(r, p).splice(i, 1); r.status = "picking"; });
    setLanded(null);
    setViewing(null);
    setSelected(p);
  };

  const mine = shown ? slots(r, shown) : [];
  const searching = !landed && !viewing && !!pid;
  const cards = Array.from({ length: g.n }, (_, k) => k);
  const rail = shown && (
    <Rail label={`${pname(g, shown)}'s cards`} focus={landed ? mine.length - 1 : Math.min(mine.length, g.n - 1)}
      filled={cards.map((k) => k < mine.length)}
      items={cards.map((k) => {
        const p = mine[k];
        if (p) {
          return { key: `${shown}:${k}`, node: (
            <div className={cn("relative h-full", landed && k === mine.length - 1 && "deal")}>
              <BigCard name={p.name} kind={kind} note={kind === "movies" ? p.info : null}
                poster={kind === "movies" ? posterAt(p.poster, "w342") ?? undefined : undefined}>
                <Button variant="outline" className="relative mt-3 h-11 w-fit max-w-full rounded-xl px-4" onClick={() => swap(shown, k)}>
                  Swap this card
                </Button>
              </BigCard>
            </div>
          ) };
        }
        if (k === mine.length && searching) {
          return { key: `${shown}:search`, node: (
            <div className="bg-card relative flex h-full min-h-0 flex-col gap-3 rounded-xl p-4">
              <h2 className="font-tall truncate text-3xl leading-none font-extrabold">{slotHeading(pname(g, shown), k, g.n)}</h2>
              <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain">
                {kind === "movies"
                  ? <MovieSearch key={`${shown}:${k}`} takenBy={takenBy} onPick={pick} />
                  : <CricketSearch key={`${shown}:${k}`} stat={r.stat as CricketStat} players={players} takenBy={takenBy} onPick={pick} />}
              </div>
            </div>
          ) };
        }
        return { key: `${shown}:empty${k}`, node: (
          <div className="border-input text-muted-foreground relative grid h-full place-items-center rounded-xl border border-dashed text-sm">
            Card {k + 1}
          </div>
        ) };
      })} />
  );

  return (
    // Nearly a full screen, so the card stays large; the scoreboard is a scroll away.
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-1 flex-col gap-4">
      <p role="status" className="sr-only">{said}</p>
      <TargetHeader r={r} />
      <ToggleGroup type="single" variant="outline" spacing={2} className="w-full flex-wrap" aria-label="Picking for"
        value={shown ?? ""} onValueChange={(v) => {
          if (!v) return;
          setLanded(null);
          if (slots(r, v).length >= g.n) return setViewing(v);
          setViewing(null);
          setSelected(v);
        }}>
        {r.order.map((p) => {
          const k = slots(r, p).length, full = k >= g.n;
          return (
            <ToggleGroupItem key={p} value={p} disabled={busy}
              className="bg-card data-[state=on]:border-primary data-[state=on]:ring-primary h-11 max-w-full gap-2 rounded-xl pr-3.5 pl-3 data-[state=on]:ring-2">
              <PlayerMark index={seat(g, p)} />
              <span className="max-w-32 truncate">{pname(g, p)}</span>
              {full ? <Check aria-label="done" /> : <span className="text-muted-foreground tabular-nums">{k}/{g.n}</span>}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      {!landed && !viewing && !pid ? (
        <>
          <Reveal g={g} r={r} commit={commit} busy={busy} setBusy={setBusy} />
          <PicksCard g={g} r={r} onRemove={busy ? undefined : swap} />
        </>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          {rail}
          {viewing && !landed && (
            <Button variant="outline" className="h-11" onClick={() => setViewing(null)}>{pid ? `Back to ${pname(g, pid)}` : "Back to the table"}</Button>
          )}
        </div>
      )}
    </div>
  );
}
