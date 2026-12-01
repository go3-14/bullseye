import { describe, expect, it } from "vitest";
import { combine, pickStat, type Parts } from "./merge";

const p = (a: number, b: number, c: number): Parts => [a, b, c];

describe("combine", () => {
  it("takes the higher figure per format", () => {
    expect(combine(p(100, 50, 10), p(90, 60, 0))).toEqual([100, 60, 10]);
  });
  it("falls back to ball-by-ball without a list", () => {
    expect(combine(null, p(1, 2, 3))).toEqual([1, 2, 3]);
    expect(combine(undefined, undefined)).toBeNull();
  });
});

describe("pickStat", () => {
  it("prefers Cricinfo, then checked, then list, then memory, then ball-by-ball", () => {
    const all = { scraped: p(1, 1, 1), checked: p(2, 2, 2), list: p(3, 3, 3), memory: p(4, 4, 4), ball: p(5, 0, 0) };
    expect(pickStat(all)).toEqual([[1, 1, 1], "c"]);
    expect(pickStat({ ...all, scraped: undefined })).toEqual([[2, 2, 2], "v"]);
    expect(pickStat({ ...all, scraped: undefined, checked: undefined })).toEqual([[5, 3, 3], "w"]);
    expect(pickStat({ memory: p(4, 4, 4), ball: p(5, 0, 0) })).toEqual([[4, 4, 4], "m"]);
    expect(pickStat({ ball: p(5, 0, 0) })).toEqual([[5, 0, 0], "a"]);
  });
  it("treats all-zero lines as none", () => {
    expect(pickStat({ checked: p(0, 0, 0), ball: p(3, 0, 0) })).toEqual([null, "-"]);
    expect(pickStat({ list: p(0, 0, 0) })).toEqual([null, "-"]);
    expect(pickStat({})).toEqual([null, "-"]);
  });
});
