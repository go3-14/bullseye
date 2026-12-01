import { describe, expect, it } from "vitest";
import { scoreJudged, scoreRound, totalPoints } from "./scoring";

const g = (id: string, value: number) => ({ id, participantId: id, value });

describe("scoreRound", () => {
  it("awards 5/3/1/0 by closeness", () => {
    const res = scoreRound([g("a", 27000), g("b", 19000), g("c", 17000), g("d", 34000)], 27599);
    const byId = Object.fromEntries(res.map((r) => [r.id, r]));
    expect(byId.a!.points).toBe(5);
    expect(byId.a!.absDifference).toBe(599);
    expect(byId.a!.difference).toBe(-599);
    expect(byId.d!.points).toBe(3);
    expect(byId.b!.points).toBe(1);
    expect(byId.c!.points).toBe(0);
  });

  it("gives an exact guess the exact bonus", () => {
    const res = scoreRound([g("a", 100), g("b", 90)], 100);
    expect(res[0]).toMatchObject({ id: "a", exact: true, points: 10, placement: 1 });
    expect(res[1]).toMatchObject({ id: "b", points: 3, placement: 2 });
  });

  it("shares placement on ties and skips the next placement", () => {
    const res = scoreRound([g("a", 90), g("b", 110), g("c", 50)], 100);
    expect(res.map((r) => r.placement)).toEqual([1, 1, 3]);
    expect(res.map((r) => r.points)).toEqual([5, 5, 1]);
  });

  it("supports custom configuration", () => {
    const res = scoreRound([g("a", 1), g("b", 5)], 5, { exactPoints: 20, placementPoints: [7] });
    expect(res.find((r) => r.id === "b")!.points).toBe(20);
    expect(res.find((r) => r.id === "a")!.points).toBe(0);
  });

  it("handles any number of participants and none", () => {
    expect(scoreRound([], 10)).toEqual([]);
    const many = Array.from({ length: 10 }, (_, i) => g(`p${i}`, i * 10));
    expect(scoreRound(many, 45)).toHaveLength(10);
  });

  it("rejects invalid input", () => {
    expect(() => scoreRound([g("a", -1)], 10)).toThrow(RangeError);
    expect(() => scoreRound([g("a", 1)], -10)).toThrow(RangeError);
    expect(() => scoreRound([g("a", NaN)], 10)).toThrow(RangeError);
  });
});

describe("scoreJudged", () => {
  it("ranks guesses against different actuals by absolute difference", () => {
    const res = scoreJudged([
      { id: "a", participantId: "a", value: 27000, actual: 27599 }, // off by 599
      { id: "b", participantId: "b", value: 500, actual: 520 }, // off by 20
      { id: "c", participantId: "c", value: 300, actual: 300 }, // exact
    ]);
    expect(res.map((r) => [r.id, r.placement, r.points])).toEqual([
      ["c", 1, 10],
      ["b", 2, 3],
      ["a", 3, 1],
    ]);
  });
});

describe("totalPoints", () => {
  it("accumulates across rounds", () => {
    const r1 = scoreRound([g("a", 100), g("b", 50)], 100);
    const r2 = scoreRound([g("a", 10), g("b", 20)], 21);
    const totals = totalPoints([r1, r2]);
    expect(totals.get("a")).toBe(10 + 3);
    expect(totals.get("b")).toBe(3 + 5);
  });
});
