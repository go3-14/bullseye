import { describe, expect, it } from "vitest";
import { checkAgainstCricsheet, checkAnchors, type Figures } from "./validate";

const fig = (runs: [number, number, number], wk: [number, number, number] = [0, 0, 0]): Figures => ({
  runs: { test: runs[0], odi: runs[1], t20i: runs[2] },
  wickets: { test: wk[0], odi: wk[1], t20i: wk[2] },
});

describe("checkAgainstCricsheet", () => {
  it("accepts scraped totals at or above Cricsheet's", () => {
    expect(checkAgainstCricsheet(fig([12400, 14234, 1382]), fig([8489, 11640, 1382]))).toEqual([]);
  });
  it("flags a scraped figure below Cricsheet's, which is impossible", () => {
    const p = checkAgainstCricsheet(fig([100, 0, 0]), fig([200, 0, 0]));
    expect(p).toHaveLength(1);
    expect(p[0]).toContain("runs test");
  });
});

describe("checkAnchors", () => {
  it("passes when anchor players match published figures", () => {
    expect(checkAnchors(new Map([["50710", fig([12400, 14234, 1382])]]))).toEqual([]);
  });
  it("reports mismatches", () => {
    const p = checkAnchors(new Map([["50710", fig([8489, 14234, 1382])]]));
    expect(p).toEqual(["KC Sangakkara runs test: got 8489, expected 12400"]);
  });
  it("ignores anchor players that were not scraped", () => {
    expect(checkAnchors(new Map())).toEqual([]);
  });
});
