/**
 * Load scraped career stats (data/scraped/stats.json) into Supabase as
 * players and immutable stat snapshots. Only changed totals produce new rows.
 *
 * Usage:
 *   npm run load -- --dry-run     # validate the file and show what would change
 *   npm run load
 *
 * Environment: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (not needed for --dry-run)
 */
import { readFileSync } from "node:fs";
import { createDb, insertSnapshots, loadLatestTotals, type SnapshotInsert } from "../src/ingest/db";
import { chunk, planSnapshots } from "../src/ingest/plan";
import { cutoffDateOf, parseScrapedFile, planPlayerRows, toPlayerTotals } from "../src/scrape/loadPlan";

function parseArgs(argv: string[]) {
  let input = "data/scraped/stats.json";
  let dryRun = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--in") input = argv[++i] ?? input;
    else if (a === "--dry-run") dryRun = true;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return { input, dryRun };
}

async function main() {
  const { input, dryRun } = parseArgs(process.argv.slice(2));
  const file = parseScrapedFile(readFileSync(input, "utf8"));
  console.log(`Read ${file.players.length} players from ${input} (generated ${file.generatedAt}).`);
  if (file.players.length === 0) throw new Error("Nothing to load.");

  if (dryRun) {
    const sample = planSnapshots(file.players.map(toPlayerTotals), new Map());
    console.log(`Dry run: would register ${file.players.length} players and insert up to ${sample.length} snapshots.`);
    return;
  }

  const db = createDb();
  const { withCricsheet, withoutCricsheet } = planPlayerRows(file.players);

  const idByCricinfo = new Map<string, string>();
  for (const [rows, onConflict] of [[withCricsheet, "external_id"], [withoutCricsheet, "cricinfo_id"]] as const) {
    for (const part of chunk(rows, 500)) {
      const { data, error } = await db.from("players").upsert(part, { onConflict }).select("id, cricinfo_id");
      if (error) throw error;
      for (const r of data ?? []) idByCricinfo.set(r.cricinfo_id as string, r.id as string);
    }
  }
  console.log(`Registered ${idByCricinfo.size} players.`);

  const keyByDbId = new Map([...idByCricinfo].map(([cricinfoId, id]) => [id, cricinfoId]));
  const latest = await loadLatestTotals(db, keyByDbId);
  const byCricinfo = new Map(file.players.map((p) => [p.cricinfoId, p]));
  const plan = planSnapshots(file.players.map(toPlayerTotals), latest);

  const rows: SnapshotInsert[] = plan.map((r) => ({
    player_id: idByCricinfo.get(r.externalId)!,
    stat_type: r.stat,
    test_value: r.values.test,
    odi_value: r.values.odi,
    t20i_value: r.values.t20i,
    source: "cricinfo",
    is_manual: false,
    cutoff_date: cutoffDateOf(byCricinfo.get(r.externalId)!),
  }));
  await insertSnapshots(db, rows);
  console.log(`Inserted ${rows.length} snapshots${rows.length === 0 ? " (nothing changed)" : ""}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
