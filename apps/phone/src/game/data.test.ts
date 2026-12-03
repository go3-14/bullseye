import { describe, expect, it } from "vitest";
import { parsePlayers, search, teamLine } from "./data";

const db = parsePlayers({
  cutoff: "2026-12-01", listsFetched: "2026-12-01", teams: ["", "India", "Indonesia"],
  players: [
    ["Rohit Sharma", [4301, 12150, 4231], [2, 9, 1], "ww", "RG Sharma", "", "Rohit Gurunath Sharma", 1, 2026],
    ["Shubman Gill", [3032, 3512, 869], null, "w-", "", "", "", 1, 2026],
    ["Rohit Paudel", [0, 1500, 900], null, "w-"],
    ["Mohit Purohit", [10, 0, 0], null, "a-"],
    ["Rohit Sharma (2)", [0, 0, 166], null, "w-", "", "", "", 2, 2026],
  ],
});

describe("player data", () => {
  it("counts no wickets as zero, so batters can be picked in wickets rounds", () => {
    expect(db.rows[1]!.wickets).toEqual([0, 0, 0]);
    expect(search(db, "gill", "wickets").map((x) => x.name)).toEqual(["Shubman Gill"]);
  });

  it("reads where and when each player played, and copes with older files", () => {
    expect(teamLine(db.rows[0]!)).toBe("India, last played 2026");
    expect(teamLine(db.rows[2]!)).toBeNull();
  });

  it("ranks exact names, then words starting with the query, then the rest", () => {
    expect(search(db, "rohit sharma", "runs").map((x) => x.name)).toEqual(["Rohit Sharma", "Rohit Sharma (2)"]);
    expect(search(db, "rohit", "runs").map((x) => x.name)).toEqual(["Rohit Sharma", "Rohit Paudel", "Rohit Sharma (2)", "Mohit Purohit"]);
  });
});
