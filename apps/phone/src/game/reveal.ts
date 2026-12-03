import { MdbError, type MdbProblem, type Ratings } from "./mdblist";
import { isFull, needsTotals } from "./rules";
import type { Game, MovieStat, Pick, Round } from "./types";

/** Films still without a score. Includes ones left to be typed in, so a later reveal can still find them. */
export const awaiting = (r: Round): Pick[] => Object.values(r.picks).flat().filter((p) => p.ref && p.total == null);

/** Look each film up, a few at a time. Stops starting new requests after the first failure. */
export async function lookUp(picks: Pick[], lookup: (ref: string) => Promise<Ratings>, atOnce = 4) {
  const found = new Map<Pick, Ratings>();
  let problem: MdbProblem | null = null;
  const queue = [...picks];
  const worker = async () => {
    for (let p = queue.shift(); p && !problem; p = queue.shift()) {
      try {
        found.set(p, await lookup(p.ref!));
      } catch (e) {
        problem = e instanceof MdbError ? e.problem : "other";
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(atOnce, picks.length) }, worker));
  return { found, problem };
}

/** Save the ratings on their picks; a film with no rating has to be typed in. */
export function applyRatings(stat: MovieStat, found: Map<Pick, Ratings>): void {
  for (const [p, r] of found) {
    p.total = r[stat];
    p.manual = r[stat] == null;
    p.src = r[stat] == null ? undefined : "md";
    p.asof = r.updated;
    if (r.link) p.link = r.link;
  }
}

/** Give up on looking up: whatever is still missing gets typed in. */
export function typeInstead(r: Round): void {
  for (const p of awaiting(r)) p.manual = true;
}

/** Move a full round on, once nothing is waiting to be looked up. */
export function finishPicking(g: Game, r: Round): void {
  if (r.status !== "picking" || !isFull(g, r) || awaiting(r).some((p) => !p.manual)) return;
  r.status = needsTotals(r).length ? "totals" : "done";
}
