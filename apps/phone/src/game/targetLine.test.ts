import { describe, expect, it } from "vitest";
import { targetLine } from "./targetLine";

describe("target line", () => {
  it("puts the target in the middle, under to the left and over to the right", () => {
    const m = targetLine([{ diff: 20 }, { diff: -10 }, { diff: 0 }]);
    expect(m.map((x) => x.row.diff)).toEqual([-10, 0, 20]);
    expect(m[1]!.at).toBe(50);
    expect(m[0]!.at).toBeLessThan(50);
    expect(m.every((x) => x.at > 0 && x.at < 100)).toBe(true);
  });

  it("stacks markers that would overlap", () => {
    expect(targetLine([{ diff: 0 }, { diff: 0 }, { diff: 0 }]).map((x) => x.lane)).toEqual([0, 1, 2]);
    expect(targetLine([{ diff: -50 }, { diff: 50 }]).map((x) => x.lane)).toEqual([0, 0]);
  });
});
