import { describe, expect, it } from "vitest";
import { METRICS, kindOf, parseScore, parseTarget, randomTarget } from "./metrics";
import { newGame, pickKey, results, startRound, takenIn } from "./rules";

describe("ratings", () => {
  it("stores ratings as whole numbers and shows them again", () => {
    expect(parseScore("letterboxd", "4.3")).toBe(43);
    expect(parseScore("letterboxd", "4,5")).toBe(45);
    expect(parseScore("imdb", "8.7")).toBe(87);
    expect(METRICS.letterboxd.format(43)).toBe("4.3");
    expect(METRICS.imdb.format(87)).toBe("8.7");
  });

  it("rejects values outside the scale or with too many decimals", () => {
    expect(parseScore("letterboxd", "5.1")).toBeNull();
    expect(parseScore("letterboxd", "4.25")).toBeNull();
    expect(parseScore("imdb", "8.75")).toBeNull();
    expect(parseScore("imdb", "-1")).toBeNull();
    expect(parseScore("letterboxd", "")).toBeNull();
    expect(parseScore("runs", "27,000")).toBe(27000);
  });

  it("only accepts targets the picks can reach", () => {
    expect(parseTarget("letterboxd", "15", 3)).toBe(150);
    expect(parseTarget("letterboxd", "15.1", 3)).toBeNull();
    expect(parseTarget("imdb", "0", 3)).toBeNull();
    expect(parseTarget("runs", "90000", 1)).toBe(90000);
  });

  it("makes reachable random targets in tenths", () => {
    for (const stat of ["letterboxd", "imdb"] as const) {
      for (const r of [0, 0.5, 0.999]) {
        const t = randomTarget(stat, 5, () => r);
        expect(parseTarget(stat, METRICS[stat].format(t), 5)).toBe(t);
        expect(t % METRICS[stat].random.step).toBe(0);
      }
    }
  });
});

describe("movie rounds", () => {
  it("ties exactly where adding decimals would not", () => {
    const g = newGame("Films", ["Ann", "Bob"], 3, 0, "movies");
    const r = startRound(g, "letterboxd", parseTarget("letterboxd", "0.6", 3)!);
    const [a, b] = r.order as [string, string];
    r.picks[a] = ["0.1", "0.2", "0.3"].map((v, i) => ({ name: `a${i}`, total: parseScore("letterboxd", v) }));
    r.picks[b] = ["0.3", "0.2", "0.1"].map((v, i) => ({ name: `b${i}`, total: parseScore("letterboxd", v) }));
    expect(results(g, r).map((x) => [x.abs, x.win])).toEqual([[0, true], [0, true]]);
  });

  it("tells films apart by id, not title", () => {
    const g = newGame("Films", ["Ann", "Bob"], 2, 0, "movies");
    const r = startRound(g, "imdb", 100);
    r.picks[r.order[0]!] = [{ name: "Heat (1995)", ref: "949", total: null }];
    expect(takenIn(g, "imdb").has(pickKey({ name: "Heat (1995)", ref: "11" }))).toBe(false);
    expect(takenIn(g, "imdb").has(pickKey({ name: "Heat", ref: "949" }))).toBe(true);
    expect(takenIn(g, "letterboxd").has(pickKey({ name: "Heat", ref: "949" }))).toBe(false);
  });

  it("treats games without a kind as cricket", () => {
    expect(kindOf({})).toBe("cricket");
    expect(kindOf(newGame("x", ["a", "b"], 1, 0, "movies"))).toBe("movies");
  });
});
