import { Badge } from "@/components/ui/badge";
import { AppBar } from "@/components/AppBar";
import { kindOf } from "@/game/metrics";
import { lastRound } from "@/game/rules";
import type { PlayersState } from "@/game/usePlayers";
import type { Game } from "@/game/types";
import { Picking } from "./game/Picking";
import { PicksCard } from "./game/PicksCard";
import { ResultCard } from "./game/ResultCard";
import { RoundSetup } from "./game/RoundSetup";
import { Scoreboard } from "./game/Scoreboard";
import { TotalsForm } from "./game/TotalsForm";
import type { Commit } from "./game/shared";

export function GameScreen({ g, players, commit, onHome }: { g: Game; players: PlayersState; commit: Commit; onHome: () => void }) {
  const r = lastRound(g);
  const db = players.status === "ready" ? players.db : null;
  const past = g.rounds.filter((x) => x.status === "done" && x !== r).reverse();
  return (
    <>
      <AppBar title={g.name} onBack={onHome} backLabel="All games"
        right={<Badge variant="secondary" className="mr-2 shrink-0 rounded-full px-3 py-1">{g.n} each</Badge>} />
      <div className="flex flex-col gap-5">
        {r?.status === "picking" ? (
          <Picking g={g} r={r} players={players} commit={commit} />
        ) : r?.status === "totals" ? (
          <>
            <TotalsForm r={r} commit={commit} />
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
          <section className="flex flex-col gap-3">
            <h2 className="font-display px-1 text-lg font-bold">Earlier rounds</h2>
            {past.map((x) => <ResultCard key={x.no} g={g} r={x} db={db} commit={commit} />)}
          </section>
        )}
        <details className="text-muted-foreground px-1 pb-6 text-sm">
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
        </details>
      </div>
    </>
  );
}
