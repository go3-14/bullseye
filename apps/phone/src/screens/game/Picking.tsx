import { useState } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { kindOf } from "@/game/metrics";
import { nextOpenAfter, pickKey, pickerFor, pname, slots, takenIn } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { CricketStat, Game, Pick, Round } from "@/game/types";
import { CricketSearch } from "./CricketSearch";
import { MovieSearch } from "./MovieSearch";
import { PicksCard } from "./PicksCard";
import { Reveal } from "./Reveal";
import { RoundHeader, seat, type Commit } from "./shared";

export function Picking({ g, r, players, commit }: { g: Game; r: Round; players: PlayersState; commit: Commit }) {
  const [selected, setSelected] = useState<string | null>(r.order[0] ?? null);
  const [busy, setBusy] = useState(false);
  const pid = pickerFor(g, r, selected);
  const taken = takenIn(g, r.stat);
  const takenBy = (key: string) => { const p = taken.get(key); return p ? pname(g, p) : undefined; };

  /** Give the current player a pick; false when someone already has it. */
  const pick = (p: Pick) => {
    if (!pid) return false;
    const by = takenBy(pickKey(p));
    if (by) { toast.error(`${p.name} was already picked by ${by}.`); return false; }
    commit(() => void slots(r, pid).push(p));
    // Stay on this player until their slots are full, then move to the next player who still needs picks.
    setSelected(slots(r, pid).length < g.n ? pid : nextOpenAfter(g, r, pid));
    toast.success(`${p.name} added for ${pname(g, pid)}`, { duration: 1500 });
    return true;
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
              className="bg-card data-[state=on]:border-primary data-[state=on]:ring-primary h-12 max-w-full gap-2 rounded-none pr-4 pl-2 data-[state=on]:ring-2">
              <PlayerAvatar name={pname(g, p)} index={seat(g, p)} />
              <span className="max-w-32 truncate">{pname(g, p)}</span>
              {full ? <Check aria-label="done" /> : <span className="text-muted-foreground tabular-nums">{k}/{g.n}</span>}
            </ToggleGroupItem>
          );
        })}
      </ToggleGroup>

      {!pid ? (
        <Reveal g={g} r={r} commit={commit} busy={busy} setBusy={setBusy} />
      ) : (
        <div className="flex flex-col gap-3">
          <h2 className="font-display truncate text-2xl font-bold tracking-tight">Pick for {pname(g, pid)}</h2>
          {kindOf(g) === "movies"
            ? <MovieSearch takenBy={takenBy} onPick={pick} />
            : <CricketSearch stat={r.stat as CricketStat} players={players} takenBy={takenBy} onPick={pick} />}
        </div>
      )}
      <PicksCard g={g} r={r} onRemove={busy ? undefined : (p, i) => { commit(() => { slots(r, p).splice(i, 1); r.status = "picking"; }); setSelected(p); }} />
    </>
  );
}
