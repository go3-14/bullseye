import { describe, expect, it } from "vitest";
import { parsePlayers } from "./players";

describe("parsePlayers", () => {
  it("reads a row into a cricketer with lower-case search keys", () => {
    const db = parsePlayers({ players: [["Virat Kohli", [9230, 14181, 4188], [0, 5, 4], "ww", "V Kohli", "2026-11-30", "Virat Kohli Legal", 1, 2024]] });
    expect(db.rows[0]).toEqual({
      name: "Virat Kohli",
      lower: "virat kohli",
      alias: "V Kohli",
      aliasLower: "v kohli",
      legal: "Virat Kohli Legal",
      legalLower: "virat kohli legal",
      runs: [9230, 14181, 4188],
      wickets: [0, 5, 4],
      src: { runs: "w", wickets: "w" },
      asof: "2026-11-30",
      team: null,
      last: 2024,
    });
  });

  it("gives a batter zero wickets and a bowler zero runs, so both stats can be picked", () => {
    const db = parsePlayers({ players: [["Batter", [100, 200, 10], null, "c-"], ["Bowler", null, [5, 6, 7], "-c"]] });
    expect(db.rows[0]!.wickets).toEqual([0, 0, 0]);
    expect(db.rows[1]!.runs).toEqual([0, 0, 0]);
  });

  it("keeps a player with neither figure as null in both stats", () => {
    const db = parsePlayers({ players: [["Nobody", null, null, "-"]] });
    expect(db.rows[0]!.runs).toBeNull();
    expect(db.rows[0]!.wickets).toBeNull();
    expect(db.rows[0]!.src).toEqual({ runs: "-", wickets: "-" });
  });

  it("looks up the team by index, where 0 means unknown, and treats blank text as missing", () => {
    const db = parsePlayers({ teams: ["", "India"], players: [["A", [1, 1, 1], null, "cc", "", "", "", 1, 2010], ["B", [1, 1, 1], null, "cc", "", "", "", 0, 0]] });
    expect(db.rows[0]!.team).toBe("India");
    expect(db.rows[0]!.alias).toBeNull();
    expect(db.rows[0]!.asof).toBeNull();
    expect(db.rows[1]!.team).toBeNull();
    expect(db.rows[1]!.last).toBeNull();
  });

  it("defaults the header fields when they are missing", () => {
    expect(parsePlayers({ players: [] })).toEqual({ cutoff: "", listsFetched: "", rows: [] });
  });
});
