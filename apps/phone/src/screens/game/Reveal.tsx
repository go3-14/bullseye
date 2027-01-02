import { useState } from "react";
import { Trophy, WifiOff } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { KeyField } from "@/components/KeyField";
import { useApiKey } from "@/game/apiKey";
import { filmRatings, PROBLEMS, type MdbProblem } from "@/game/mdblist";
import { KINDS, kindOf } from "@/game/metrics";
import { applyRatings, awaiting, finishPicking, lookUp, typeInstead } from "@/game/reveal";
import { isFull } from "@/game/rules";
import type { Game, MovieStat, Round } from "@/game/types";
import { armFlip } from "@/table/flip";
import { plural, roundFlipKey, type Commit } from "./shared";

/** Moves a full round on. When that ends the round, its flip is armed: it plays on this visit only. */
function finish(g: Game, r: Round): void {
  finishPicking(g, r);
  if (r.status === "done") armFlip(roundFlipKey(g, r));
}

/** The end of picking. Movie rounds fetch their ratings here, so they are as fresh as they can be. */
export function Reveal({ g, r, commit, busy, setBusy }: { g: Game; r: Round; commit: Commit; busy: boolean; setBusy: (b: boolean) => void }) {
  const key = useApiKey();
  const [problem, setProblem] = useState<MdbProblem | null>(null);
  const movies = kindOf(g) === "movies";

  const reveal = async () => {
    if (!isFull(g, r)) return void toast.error(`Everyone needs ${plural(g.n, KINDS[kindOf(g)].one)} first.`);
    const films = movies ? awaiting(r) : [];
    if (films.length && !key) return setProblem("key");
    setBusy(true);
    setProblem(null);
    const { found, problem } = await lookUp(films, (ref) => filmRatings(ref, key, AbortSignal.timeout(15000)));
    commit(() => {
      applyRatings(r.stat as MovieStat, found);
      // Anything that failed stays unmarked, so the round stays open for another try.
      if (!problem) finish(g, r);
    });
    setProblem(problem);
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">Everyone has {plural(g.n, KINDS[kindOf(g)].one)}. Swap any card above, or turn them over.</p>
      {problem && (
        <>
          <Alert>
            <WifiOff />
            <AlertDescription>{key ? PROBLEMS[problem] : "Movie ratings need a key. Add it below, then reveal again."}</AlertDescription>
          </Alert>
          {problem === "key" && <KeyField />}
        </>
      )}
      <Button size="lg" className="h-14 rounded-xl text-lg" disabled={busy} onClick={reveal}>
        {busy ? <Spinner data-icon="inline-start" /> : <Trophy data-icon="inline-start" />}
        {busy ? "Fetching ratings…" : "Turn them over"}
      </Button>
      {busy && <p role="status" className="text-muted-foreground text-center text-sm">Looking up {movies ? "ratings on MDBList" : "the totals"}. This can take a few seconds.</p>}
      {problem && !busy && (
        <Button variant="ghost" className="h-11 rounded-xl" onClick={() => commit(() => { typeInstead(r); finish(g, r); })}>
          Type the ratings myself
        </Button>
      )}
    </div>
  );
}
