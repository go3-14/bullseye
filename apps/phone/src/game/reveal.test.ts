import { describe, expect, it } from "vitest";
import { MdbError, type Ratings } from "./mdblist";
import { applyRatings, awaiting, finishPicking, lookUp, typeInstead } from "./reveal";
import { newGame, results, startRound } from "./rules";

const rated = (letterboxd: number | null): Ratings => ({ letterboxd, imdb: 70, link: "https://letterboxd.com/film/x/", updated: "2026-12-01" });

function round() {
  const g = newGame("Films", ["Ann", "Bob"], 1, 0, "movies");
  const r = startRound(g, "letterboxd", 43);
  r.picks[r.order[0]!] = [{ name: "Heat (1995)", ref: "949", total: null }];
  r.picks[r.order[1]!] = [{ name: "Dune: Part Three (2026)", ref: "2", total: null }];
  return { g, r };
}

describe("revealing a movie round", () => {
  it("fills in ratings and asks for the ones that don't exist", async () => {
    const { g, r } = round();
    const { found, problem } = await lookUp(awaiting(r), async (ref) => rated(ref === "949" ? 43 : null));
    expect(problem).toBeNull();
    applyRatings("letterboxd", found);
    finishPicking(g, r);
    expect(r.status).toBe("totals");
    expect(r.picks[r.order[1]!]![0]).toMatchObject({ manual: true, total: null });
    r.picks[r.order[1]!]![0]!.total = 30;
    r.status = "done";
    expect(results(g, r)[0]).toMatchObject({ total: 43, win: true });
  });

  it("keeps the round open when a lookup fails, keeping what it got", async () => {
    const { g, r } = round();
    const { found, problem } = await lookUp(awaiting(r), async (ref) => { if (ref === "2") throw new MdbError("offline"); return rated(43); }, 1);
    expect(problem).toBe("offline");
    applyRatings("letterboxd", found);
    finishPicking(g, r);
    expect(r.status).toBe("picking");
    expect(awaiting(r)).toHaveLength(1);
    typeInstead(r);
    finishPicking(g, r);
    expect(r.status).toBe("totals");
  });
});
