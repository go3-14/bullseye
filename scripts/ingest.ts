/**
 * Ingest Cricsheet international matches into Supabase as immutable
 * career-stat snapshots.
 *
 * Usage:
 *   npm run ingest                      # download from cricsheet.org and write to the DB
 *   npm run ingest -- --dry-run         # parse and print top players, no DB needed
 *   npm run ingest -- --file a.zip --file b.zip --dry-run   # use local zips
 *   npm run ingest -- --women           # also count women's internationals
 *
 * Environment (not needed for --dry-run):
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *   CRICSHEET_BASE_URL (default https://cricsheet.org/downloads)
 *
 * Data: Cricsheet (https://cricsheet.org). Please keep attribution in the app.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { strFromU8, unzipSync } from "fflate";
import {
  addMatch,
  newAggregate,
  sumTotals,
  type CricsheetMatch,
} from "../src/ingest/cricsheet";
import { chunk, planSnapshots, snapshotKey, type StatKind } from "../src/ingest/plan";
import type { FormatTotals } from "../src/ingest/cricsheet";

const ARCHIVES = ["tests_json.zip", "odis_json.zip", "t20s_json.zip"];

function parseArgs(argv: string[]) {
  const files: string[] = [];
  let dryRun = false;
  let women = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") dryRun = true;
    else if (a === "--women") women = true;
    else if (a === "--file") files.push(argv[++i] ?? "");
    else throw new Error(`Unknown argument: ${a}`);
  }
  return { files, dryRun, women };
}

async function loadZips(files: string[]): Promise<Uint8Array[]> {
  if (files.length) return files.map((f) => new Uint8Array(readFileSync(f)));
  const base = process.env.CRICSHEET_BASE_URL ?? "https://cricsheet.org/downloads";
  const out: Uint8Array[] = [];
  for (const name of ARCHIVES) {
    const url = `${base}/${name}`;
    console.log(`Downloading ${url}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
    out.push(new Uint8Array(await res.arrayBuffer()));
  }
  return out;
}

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing environment variable ${name}`);
  return v;
}

async function main() {
  const { files, dryRun, women } = parseArgs(process.argv.slice(2));
  const genders = women ? ["male", "female"] : ["male"];

  const agg = newAggregate();
  for (const zip of await loadZips(files)) {
    const entries = unzipSync(zip, { filter: (f) => f.name.endsWith(".json") });
    for (const data of Object.values(entries)) {
      addMatch(agg, JSON.parse(strFromU8(data)) as CricsheetMatch, { genders });
    }
  }

  console.log(
    `Matches counted: ${agg.matchesCounted}, skipped: ${agg.matchesSkipped}, ` +
      `players: ${agg.players.size}, cutoff: ${agg.cutoffDate}`,
  );
  if (agg.matchesCounted === 0 || !agg.cutoffDate) {
    throw new Error("No matches counted; refusing to write anything.");
  }

  if (dryRun) {
    const top = (stat: StatKind) =>
      [...agg.players.values()]
        .sort((a, b) => sumTotals(b[stat]) - sumTotals(a[stat]))
        .slice(0, 10)
        .map((p) => `  ${p.name.padEnd(24)} ${String(sumTotals(p[stat])).padStart(6)}  ${JSON.stringify(p[stat])}`);
    console.log("Top 10 runs:\n" + top("runs").join("\n"));
    console.log("Top 10 wickets:\n" + top("wickets").join("\n"));
    return;
  }

  const db = createClient(required("SUPABASE_URL"), required("SUPABASE_SERVICE_ROLE_KEY"), {
    auth: { persistSession: false },
  });

  // 1. Upsert players, collecting their database ids.
  const idByExternal = new Map<string, string>();
  const playerRows = [...agg.players.values()].map((p) => ({
    external_id: p.externalId,
    canonical_name: p.name,
  }));
  for (const part of chunk(playerRows, 500)) {
    const { data, error } = await db
      .from("players")
      .upsert(part, { onConflict: "external_id" })
      .select("id, external_id");
    if (error) throw error;
    for (const r of data ?? []) idByExternal.set(r.external_id as string, r.id as string);
  }

  // 2. Load the latest stored snapshots so unchanged rows are skipped.
  const latest = new Map<string, FormatTotals>();
  const externalByDbId = new Map([...idByExternal].map(([e, id]) => [id, e]));
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("latest_stat_snapshots")
      .select("player_id, stat_type, test_value, odi_value, t20i_value")
      .range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) {
      const ext = externalByDbId.get(r.player_id as string);
      if (ext) {
        latest.set(snapshotKey(ext, r.stat_type as StatKind), {
          test: r.test_value as number,
          odi: r.odi_value as number,
          t20i: r.t20i_value as number,
        });
      }
    }
    if (!data || data.length < 1000) break;
  }

  // 3. Insert new immutable snapshots.
  const plan = planSnapshots(agg.players.values(), latest);
  const rows = plan.map((r) => ({
    player_id: idByExternal.get(r.externalId)!,
    stat_type: r.stat,
    test_value: r.values.test,
    odi_value: r.values.odi,
    t20i_value: r.values.t20i,
    source: "cricsheet",
    is_manual: false,
    cutoff_date: agg.cutoffDate,
  }));
  for (const part of chunk(rows, 500)) {
    const { error } = await db.from("stat_snapshots").insert(part);
    if (error) throw error;
  }
  console.log(`Inserted ${rows.length} new snapshots (${plan.length === 0 ? "nothing changed" : "done"}).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
