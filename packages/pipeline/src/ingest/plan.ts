import { sumTotals, type FormatTotals, type PlayerTotals } from "./cricsheet";

export type StatKind = "runs" | "wickets";

export interface SnapshotRow {
  externalId: string;
  stat: StatKind;
  values: FormatTotals;
}

export const snapshotKey = (externalId: string, stat: StatKind): string => `${externalId}:${stat}`;

const same = (a: FormatTotals, b: FormatTotals): boolean =>
  a.test === b.test && a.odi === b.odi && a.t20i === b.t20i;

/**
 * Decide which snapshot rows to insert.
 *
 * - Zero-total statistics are skipped (nobody wants to guess a 0).
 * - A snapshot identical to the player's latest stored one is skipped, so
 *   re-running the job does not bloat the immutable snapshots table.
 */
export function planSnapshots(
  players: Iterable<PlayerTotals>,
  latest: ReadonlyMap<string, FormatTotals>,
): SnapshotRow[] {
  const rows: SnapshotRow[] = [];
  for (const p of players) {
    for (const stat of ["runs", "wickets"] as const) {
      const values = p[stat];
      if (sumTotals(values) === 0) continue;
      const prev = latest.get(snapshotKey(p.externalId, stat));
      if (prev && same(prev, values)) continue;
      rows.push({ externalId: p.externalId, stat, values });
    }
  }
  return rows;
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
