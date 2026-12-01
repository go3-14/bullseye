/**
 * Ingest Cricsheet international matches.
 *
 * Cricsheet only has ball-by-ball records for some matches, so its career
 * totals are INCOMPLETE for older careers. By default this script therefore
 * only registers players (identity). Snapshots are written only with
 * --write-snapshots, and the game never offers Cricsheet-sourced snapshots.
 * For real totals use `npm run scrape` and `npm run load`.
 *
 * Usage:
 *   npm run ingest -- --dry-run                 # parse and print top players, no DB
 *   npm run ingest                              # register players in Supabase
 *   npm run ingest -- --file a.zip --dry-run    # use local archives
 *   npm run ingest -- --women                   # also count women's internationals
 *   npm run ingest -- --write-snapshots         # also store (incomplete) Cricsheet totals
 *
 * Environment (not needed for --dry-run): SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Data: Cricsheet (https://cricsheet.org). Keep attribution in the app.
 */
import { aggregateZips, loadZips } from "../src/ingest/download";
import { createDb, insertSnapshots, loadLatestTotals, type SnapshotInsert } from "../src/ingest/db";
import { sumTotals } from "../src/ingest/cricsheet";
import { chunk, planSnapshots, type StatKind } from "../src/ingest/plan";

function parseArgs(argv: string[]) {
  const files: string[] = [];
  let dryRun = false;
  let women = false;
  let writeSnapshots = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry-run") dryRun = true;
    else if (a === "--women") women = true;
    else if (a === "--write-snapshots") writeSnapshots = true;
    else if (a === "--file") files.push(argv[++i] ?? "");
    else throw new Error(`Unknown argument: ${a}`);
  }
  return { files, dryRun, women, writeSnapshots };
}

async function main() {
  const { files, dryRun, women, writeSnapshots } = parseArgs(process.argv.slice(2));
  const agg = aggregateZips(await loadZips(files), women ? ["male", "female"] : ["male"]);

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
    console.log("Top 10 runs (INCOMPLETE for older careers):\n" + top("runs").join("\n"));
    console.log("Top 10 wickets (INCOMPLETE for older careers):\n" + top("wickets").join("\n"));
    return;
  }

  const db = createDb();

  // New players only: never overwrite names that the Cricinfo loader has already
  // improved (for example "Virat Kohli" instead of the scorecard name "V Kohli").
  const playerRows = [...agg.players.values()].map((p) => ({
    external_id: p.externalId,
    canonical_name: p.name,
    search_text: p.name.toLowerCase(),
  }));
  for (const part of chunk(playerRows, 500)) {
    const { error } = await db.from("players").upsert(part, { onConflict: "external_id", ignoreDuplicates: true });
    if (error) throw error;
  }

  const idByExternal = new Map<string, string>();
  for (const part of chunk([...agg.players.keys()], 200)) {
    const { data, error } = await db.from("players").select("id, external_id").in("external_id", part);
    if (error) throw error;
    for (const r of data ?? []) idByExternal.set(r.external_id as string, r.id as string);
  }
  console.log(`Registered ${idByExternal.size} players.`);

  if (!writeSnapshots) {
    console.log("Skipping Cricsheet snapshots (incomplete data). Use --write-snapshots to store them anyway.");
    return;
  }

  const externalByDbId = new Map([...idByExternal].map(([e, id]) => [id, e]));
  const latest = await loadLatestTotals(db, externalByDbId);
  const plan = planSnapshots(agg.players.values(), latest);
  const rows: SnapshotInsert[] = plan.map((r) => ({
    player_id: idByExternal.get(r.externalId)!,
    stat_type: r.stat,
    test_value: r.values.test,
    odi_value: r.values.odi,
    t20i_value: r.values.t20i,
    source: "cricsheet",
    is_manual: false,
    cutoff_date: agg.cutoffDate!,
  }));
  await insertSnapshots(db, rows);
  console.log(`Inserted ${rows.length} Cricsheet snapshots.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
