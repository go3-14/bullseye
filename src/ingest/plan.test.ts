import { describe, expect, it } from "vitest";
import { chunk, planSnapshots, snapshotKey } from "./plan";
import type { PlayerTotals } from "./cricsheet";

const player = (id: string, runs: [number, number, number], wk: [number, number, number]): PlayerTotals => ({
  externalId: id,
  name: id,
  runs: { test: runs[0], odi: runs[1], t20i: runs[2] },
  wickets: { test: wk[0], odi: wk[1], t20i: wk[2] },
  matches: { test: 0, odi: 0, t20i: 0 },
});

describe("planSnapshots", () => {
  it("skips zero totals", () => {
    const rows = planSnapshots([player("a", [10, 0, 0], [0, 0, 0])], new Map());
    expect(rows.map((r) => r.stat)).toEqual(["runs"]);
  });

  it("skips snapshots identical to the latest stored one", () => {
    const latest = new Map([[snapshotKey("a", "runs"), { test: 10, odi: 0, t20i: 0 }]]);
    const rows = planSnapshots([player("a", [10, 0, 0], [0, 3, 0])], latest);
    expect(rows.map((r) => r.stat)).toEqual(["wickets"]);
  });

  it("inserts a new snapshot when totals changed", () => {
    const latest = new Map([[snapshotKey("a", "runs"), { test: 10, odi: 0, t20i: 0 }]]);
    const rows = planSnapshots([player("a", [10, 5, 0], [0, 0, 0])], latest);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.values.odi).toBe(5);
  });
});

describe("chunk", () => {
  it("splits into fixed-size pieces", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 3)).toEqual([]);
  });
});
