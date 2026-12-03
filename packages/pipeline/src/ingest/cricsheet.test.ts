import { describe, expect, it } from "vitest";
import { aggregateMatches, sumTotals, type CricsheetMatch } from "./cricsheet";

// Synthetic fixtures shaped like Cricsheet JSON. Not real match data.
const people = { "Batter One": "aaaa0001", "Bowler One": "bbbb0002", "Fielder": "cccc0003" };

function match(
  over: Partial<NonNullable<CricsheetMatch["info"]>>,
  deliveries: object[],
  extra: object = {},
): CricsheetMatch {
  return {
    info: {
      gender: "male",
      match_type: "ODI",
      team_type: "international",
      dates: ["2024-01-01", "2024-01-02"],
      registry: { people: { ...people, "An Umpire": "dddd0004" } },
      players: { "Team A": ["Batter One", "Fielder"], "Team B": ["Bowler One"] },
      ...over,
    },
    innings: [{ overs: [{ deliveries: deliveries as never }], ...extra }],
  };
}

const ball = (runs: number, wickets?: { kind: string }[]) => ({
  batter: "Batter One",
  bowler: "Bowler One",
  runs: { batter: runs },
  ...(wickets ? { wickets } : {}),
});

describe("aggregateMatches", () => {
  it("sums batter runs per format", () => {
    const res = aggregateMatches([
      match({ match_type: "ODI" }, [ball(4), ball(6)]),
      match({ match_type: "Test" }, [ball(1)]),
      match({ match_type: "T20" }, [ball(2), ball(0)]),
    ]);
    const p = res.players.get("aaaa0001")!;
    expect(p.runs).toEqual({ test: 1, odi: 10, t20i: 2 });
    expect(sumTotals(p.runs)).toBe(13);
  });

  it("credits only bowler dismissals as wickets", () => {
    const res = aggregateMatches([
      match({}, [
        ball(0, [{ kind: "bowled" }]),
        ball(0, [{ kind: "caught" }]),
        ball(0, [{ kind: "caught and bowled" }]),
        ball(0, [{ kind: "lbw" }]),
        ball(0, [{ kind: "stumped" }]),
        ball(0, [{ kind: "hit wicket" }]),
        ball(0, [{ kind: "run out" }]),
        ball(0, [{ kind: "retired hurt" }]),
        ball(0, [{ kind: "obstructing the field" }]),
      ]),
    ]);
    expect(res.players.get("bbbb0002")!.wickets.odi).toBe(6);
  });

  it("ignores super overs", () => {
    const res = aggregateMatches([match({}, [ball(6, [{ kind: "bowled" }])], { super_over: true })]);
    expect(res.players.get("aaaa0001")!.runs.odi).toBe(0);
    expect(res.players.get("bbbb0002")!.wickets.odi).toBe(0);
  });

  it("skips non-international, non-supported types and women's by default", () => {
    const res = aggregateMatches([
      match({ team_type: "club" }, [ball(50)]),
      match({ match_type: "IT20" }, [ball(50)]),
      match({ match_type: "MDM" }, [ball(50)]),
      match({ gender: "female" }, [ball(50)]),
    ]);
    expect(res.matchesCounted).toBe(0);
    expect(res.matchesSkipped).toBe(4);
    expect(res.players.size).toBe(0);
  });

  it("can include women's matches", () => {
    const res = aggregateMatches([match({ gender: "female" }, [ball(5)])], { genders: ["male", "female"] });
    expect(res.players.get("aaaa0001")!.runs.odi).toBe(5);
  });

  it("registers only players who took the field, not umpires, and counts matches", () => {
    const res = aggregateMatches([match({}, [ball(1)]), match({ match_type: "Test" }, [ball(1)])]);
    expect(res.players.has("dddd0004")).toBe(false);
    expect(res.players.get("aaaa0001")!.matches).toEqual({ test: 1, odi: 1, t20i: 0 });
  });

  it("registers players with no runs or wickets and tracks cutoff date", () => {
    const res = aggregateMatches([
      match({ dates: ["2023-05-01"] }, [ball(1)]),
      match({ dates: ["2024-02-09", "2024-02-10"] }, [ball(1)]),
    ]);
    expect(res.players.has("cccc0003")).toBe(true);
    expect(res.cutoffDate).toBe("2024-02-10");
    expect(res.matchesCounted).toBe(2);
  });

  it("returns an empty result for no matches", () => {
    const res = aggregateMatches([]);
    expect(res.cutoffDate).toBeNull();
    expect(res.players.size).toBe(0);
  });
});
