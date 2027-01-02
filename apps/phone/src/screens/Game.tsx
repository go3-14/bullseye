import { useEffect, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { AppBar } from "@/components/AppBar";
import { kindOf } from "@/game/metrics";
import { lastRound } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { Game } from "@/game/types";
import { disarmFlip, isArmed } from "@/table/flip";
import { useLight } from "@/table/light";
import { Picking } from "./game/Picking";
import { PicksCard } from "./game/PicksCard";
import { ResultCard } from "./game/ResultCard";
import { RoundFlip } from "./game/RoundFlip";
import { RoundSetup } from "./game/RoundSetup";
import { Scoreboard } from "./game/Scoreboard";
import { TotalsForm } from "./game/TotalsForm";
import { roundFlipKey, type Commit } from "./game/shared";

export function GameScreen({ g, players, commit, onHome }: { g: Game; players: PlayersState; commit: Commit; onHome: () => void }) {
  const r = lastRound(g);
  const db = players.status === "ready" ? players.db : null;
  const past = g.rounds.filter((x) => x.status === "done" && x !== r).reverse();
  const flipKey = r ? roundFlipKey(g, r) : "";
  // A round that ends on this visit flips first. Latched while it is still armed, so the flip survives
  // the re-render that marks it done; a refresh or a reopened game never finds it armed.
  const [latched, setLatched] = useState<string | null>(null);
  const [settled, setSettled] = useState<string | null>(null);
  if (r?.status === "done" && latched !== flipKey && isArmed(flipKey)) setLatched(flipKey);
  useEffect(() => () => disarmFlip(flipKey), [flipKey]);
  const flipping = !!r && r.status === "done" && latched === flipKey && settled !== flipKey;

  return (
    <>
      <AppBar title={g.name} onBack={onHome} backLabel="All games"
        right={<Badge variant="secondary" className="mr-2 shrink-0 rounded-xl px-3 py-1">{g.n} each</Badge>} />
      <div className="flex flex-1 flex-col gap-5">
        {r?.status === "picking" ? (
          <Picking g={g} r={r} players={players} commit={commit} />
        ) : r?.status === "totals" ? (
          <>
            <TotalsForm g={g} r={r} commit={commit} />
            <PicksCard g={g} r={r} />
          </>
        ) : flipping ? (
          <RoundFlip key={flipKey} g={g} r={r} onDone={() => setSettled(flipKey)} />
        ) : (
          <>
            {r && <LatestRound><ResultCard g={g} r={r} db={db} commit={commit} latest /></LatestRound>}
            <RoundSetup g={g} commit={commit} />
          </>
        )}
        {!flipping && <Scoreboard g={g} />}
        {past.length > 0 && !flipping && (
          <section className="flex flex-col gap-3">
            <h2 className="font-tall px-1 text-2xl leading-none font-extrabold uppercase">Earlier rounds</h2>
            {past.map((x) => <ResultCard key={x.no} g={g} r={x} db={db} commit={commit} />)}
          </section>
        )}
        {!flipping && <details className="text-muted-foreground px-1 pb-6 text-sm">
          <summary className="min-h-11 cursor-pointer py-3">{kindOf(g) === "movies" ? "Where the ratings come from" : "Where the totals come from"}</summary>
          {kindOf(g) === "movies" ? (
            <p className="leading-relaxed">
              Ratings are fetched from MDBList when you reveal a round, then saved with it. MDBList keeps its own copy of Letterboxd and IMDb
              ratings, which can trail the sites, by months for some older or smaller films. Tap the pencil to correct any rating.
            </p>
          ) : (
            <p className="leading-relaxed">
              Each total shows its source. “Wikipedia” figures come from Wikipedia's per-country player lists and can lag a match or two for
              active players. “Checked” means a retired great's final figures were checked against published sources. Totals marked ≈ come from
              Cricsheet ball-by-ball data{db?.cutoff ? ` up to ${db.cutoff}` : ""} and can be short. Tap the pencil to correct any total.
            </p>
          )}
        </details>}
      </div>
    </>
  );
}

/** The result on the plain table, between the round and the next set-up. */
function LatestRound({ children }: { children: ReactNode }) {
  useLight(0.8);
  return <>{children}</>;
}
