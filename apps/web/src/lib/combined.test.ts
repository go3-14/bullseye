import { describe, expect, it } from "vitest";
import { evaluateCombined, sumValues } from "./combined";

const sets = [
  { id: "A", values: [300, 250, 450] }, // 1000
  { id: "B", values: [200, 300, 400] }, // 900
  { id: "C", values: [500, 600] }, // 1100, two cricketers
];

describe("evaluateCombined", () => {
  it("sums sets of any size", () => {
    expect(sumValues([1, 2, 3, 4])).toBe(10);
    expect(evaluateCombined(sets, "highest").results.map((r) => r.total)).toEqual([1000, 900, 1100]);
  });

  it("exact: only matching totals win", () => {
    expect(evaluateCombined(sets, "exact", 1000).winnerIds).toEqual(["A"]);
    expect(evaluateCombined(sets, "exact", 950).winnerIds).toEqual([]);
  });

  it("closest: smallest absolute difference wins", () => {
    expect(evaluateCombined(sets, "closest", 920).winnerIds).toEqual(["B"]);
  });

  it("closest: ties all win", () => {
    expect(evaluateCombined(sets, "closest", 950).winnerIds.sort()).toEqual(["A", "B"]);
  });

  it("under: highest total not exceeding target", () => {
    expect(evaluateCombined(sets, "under", 1050).winnerIds).toEqual(["A"]);
    expect(evaluateCombined(sets, "under", 100).winnerIds).toEqual([]);
  });

  it("over: lowest total at least the target", () => {
    expect(evaluateCombined(sets, "over", 950).winnerIds).toEqual(["A"]);
    expect(evaluateCombined(sets, "over", 5000).winnerIds).toEqual([]);
  });

  it("highest: largest total wins and ignores target", () => {
    expect(evaluateCombined(sets, "highest").winnerIds).toEqual(["C"]);
  });

  it("handles no sets", () => {
    expect(evaluateCombined([], "closest", 100).winnerIds).toEqual([]);
  });
});
