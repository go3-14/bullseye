import { describe, expect, it } from "vitest";
import { isFull, needsTotals, newGame, nextOpenAfter, pickerFor, randomTarget, results, scoreboard, startRound, takenIn, toInt } from "./rules";
import { KEY, loadState, saveState } from "./store";
import { parsePlayers, search, sourceLabel } from "./data";
import type { Game } from "./types";

const game = (): Game => newGame("Test", ["Ann", "Bob", "Cat"], 2, 0);

describe("rounds and free picking", () => {
  it("rotates the first picker each round", () => {
    const g = game();
    const r1 = startRound(g, "runs", 10000);
    r1.status = "done";
    const r2 = startRound(g, "wickets", 500);
    expect(r1.order[0]).toBe(g.players[0]!.id);
    expect(r2.order[0]).toBe(g.players[1]!.id);
    expect(r2.stat).toBe("wickets");
  });

  it("lets any player with an open slot pick, then moves on", () => {
    const g = game();
    const r = startRound(g, "runs", 100);
    const [a, b, c] = r.order as [string, string, string];
    expect(pickerFor(g, r, c)).toBe(c);
    r.picks[c] = [{ name: "X", total: 1 }, { name: "Y", total: 1 }];
    expect(pickerFor(g, r, c)).toBe(a); // full, falls back to the first open player
    expect(nextOpenAfter(g, r, c)).toBe(a);
    r.picks[a] = [{ name: "P", total: 1 }, { name: "Q", total: 1 }];
    r.picks[b] = [{ name: "R", total: 1 }, { name: "S", total: 1 }];
    expect(isFull(g, r)).toBe(true);
    expect(pickerFor(g, r, a)).toBeNull();
  });

  it("allows each pick once per statistic in a game", () => {
    const g = game();
    const r = startRound(g, "runs", 100);
    r.picks[r.order[0]!] = [{ name: "Virat Kohli", total: 1 }];
    expect(takenIn(g, "runs").get("virat kohli")).toBe(r.order[0]);
    expect(takenIn(g, "wickets").has("virat kohli")).toBe(false);
    const w = startRound(g, "wickets", 10);
    w.picks[w.order[0]!] = [{ name: "Virat Kohli", total: 0 }];
    expect(takenIn(g, "wickets").get("virat kohli")).toBe(w.order[0]);
    expect(takenIn(g, "runs").get("virat kohli")).toBe(r.order[0]);
  });
});

describe("results", () => {
  it("picks the closest total, shares ties, and uses fixes", () => {
    const g = game();
    const r = startRound(g, "runs", 100);
    const [a, b, c] = r.order as [string, string, string];
    r.picks[a] = [{ name: "1", total: 90 }];
    r.picks[b] = [{ name: "2", total: 110 }];
    r.picks[c] = [{ name: "3", total: 300, fix: 50 }];
    r.status = "done";
    const rows = results(g, r);
    expect(rows.filter((x) => x.win).map((x) => x.name).sort()).toEqual(["Ann", "Bob"]);
    expect(rows.find((x) => x.pid === c)!.total).toBe(50);
    expect(scoreboard(g).filter((s) => s.wins === 1)).toHaveLength(2);
  });

  it("finds hand-added picks that still need a total", () => {
    const g = game();
    const r = startRound(g, "runs", 100);
    r.picks[r.order[0]!] = [{ name: "Someone", manual: true, total: null }];
    expect(needsTotals(r)).toHaveLength(1);
  });

  it("parses numbers and random targets", () => {
    expect(toInt("12,000")).toBe(12000);
    expect(toInt("1.5")).toBeNull();
    expect(randomTarget("runs", 3, () => 0)).toBe(9000);
    expect(randomTarget("wickets", 3, () => 0) % 10).toBe(0);
  });
});

describe("storage", () => {
  it("opens games saved by the first version of the page", () => {
    // Shape written by the earlier single-file version of the game.
    const old = { games: [{ id: "g1", name: "Saturday", created: 1, n: 1, players: [{ id: "p1", name: "Ann" }, { id: "p2", name: "Bob" }],
      rounds: [{ no: 1, stat: "runs", target: 5000, order: ["p1", "p2"], status: "done",
        picks: { p1: [{ name: "Virat Kohli", total: 27000, parts: [9000, 14000, 4000], src: "w", asof: null, legal: null }], p2: [{ name: "X", manual: true, total: 10 }] } }] }],
      openId: "g1" };
    const mem = new Map([[KEY, JSON.stringify(old)]]);
    const { state, ok } = loadState({ getItem: (k) => mem.get(k) ?? null });
    expect(ok).toBe(true);
    expect(state.openId).toBe("g1");
    expect(scoreboard(state.games[0]!)[0]!.name).toBe("Bob");
    saveState(state, { setItem: (k, v) => mem.set(k, v) });
    expect(JSON.parse(mem.get(KEY)!)).toEqual(old);
  });

  it("starts empty on unreadable storage", () => {
    expect(loadState({ getItem: () => "{oops" })).toEqual({ state: { games: [], openId: null }, ok: false });
  });
});

describe("player data", () => {
  const db = parsePlayers({ listsFetched: "2026-11-30", players: [
    ["Virat Kohli", [9230, 14181, 4188], [0, 5, 4], "ww", "V Kohli", undefined, "Virat Kohli"],
    ["MS Dhoni", [4876, 10773, 1617], null, "w-", "MS Dhoni", undefined, "Mahendra Singh Dhoni"],
  ] });
  it("searches common, scorecard and legal names", () => {
    expect(search(db, "kohli", "runs").map((x) => x.name)).toEqual(["Virat Kohli"]);
    expect(search(db, "v kohli", "runs")).toHaveLength(1);
    expect(search(db, "mahendra", "runs").map((x) => x.name)).toEqual(["MS Dhoni"]);
    expect(search(db, "dhoni", "wickets").map((x) => x.wickets)).toEqual([[0, 0, 0]]);
    expect(search(db, "k", "runs")).toEqual([]);
  });
  it("labels sources", () => {
    expect(sourceLabel("w", null, db)).toBe("Wikipedia, 2026-11-30");
    expect(sourceLabel("a", null, db)).toBe("≈ Cricsheet");
    expect(sourceLabel("-", null, db)).toBe("");
  });
});
