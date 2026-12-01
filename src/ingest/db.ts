import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FormatTotals } from "./cricsheet";
import { chunk, snapshotKey, type StatKind } from "./plan";

export function requiredEnv(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

export function createDb(): SupabaseClient {
  return createClient(requiredEnv("SUPABASE_URL"), requiredEnv("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });
}

/**
 * Load the latest trusted snapshot totals (the view excludes Cricsheet-derived
 * rows), keyed by `snapshotKey(keyOfDbId(playerId), stat)`. Players whose id is
 * not in `keyByDbId` are ignored.
 */
export async function loadLatestTotals(
  db: SupabaseClient,
  keyByDbId: ReadonlyMap<string, string>,
): Promise<Map<string, FormatTotals>> {
  const latest = new Map<string, FormatTotals>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("latest_stat_snapshots")
      .select("player_id, stat_type, test_value, odi_value, t20i_value")
      .range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) {
      const key = keyByDbId.get(r.player_id as string);
      if (key) {
        latest.set(snapshotKey(key, r.stat_type as StatKind), {
          test: r.test_value as number,
          odi: r.odi_value as number,
          t20i: r.t20i_value as number,
        });
      }
    }
    if (!data || data.length < 1000) break;
  }
  return latest;
}

export interface SnapshotInsert {
  player_id: string;
  stat_type: StatKind;
  test_value: number;
  odi_value: number;
  t20i_value: number;
  source: "cricsheet" | "cricinfo" | "manual";
  is_manual: boolean;
  cutoff_date: string;
}

export async function insertSnapshots(db: SupabaseClient, rows: SnapshotInsert[]): Promise<void> {
  for (const part of chunk(rows, 500)) {
    const { error } = await db.from("stat_snapshots").insert(part);
    if (error) throw error;
  }
}
