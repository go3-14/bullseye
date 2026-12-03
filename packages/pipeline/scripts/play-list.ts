/**
 * Write data/current-players.csv: men from the 12 full-member nations whose
 * latest international (Test, ODI or T20I) is on or after --since (default
 * 2024-01-01), with their Cricinfo ids from Cricsheet's register.
 *
 *   npm run play:list
 *   npm run play:list -- --since 2025-01-01
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { forEachMatch, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { newCurrentTracker } from "../src/ingest/current";
import { parsePeopleCsv } from "../src/ingest/people";

export async function buildCurrentList(since = "2024-01-01", out = "data/current-players.csv") {
  const people = parsePeopleCsv(await loadPeopleCsv());
  const tracker = newCurrentTracker();
  forEachMatch(await loadZips([]), (m) => tracker.add(m));
  const current = tracker.select(since);
  const missing = current.filter((p) => !people.get(p.id)?.cricinfoId);
  const csv = ["cricinfo_id,cricsheet_id,name,team,last_match",
    ...current.filter((p) => people.get(p.id)?.cricinfoId).map((p) =>
      [people.get(p.id)!.cricinfoId, p.id, `"${p.name.replace(/"/g, '""')}"`, p.team, p.lastMatch].join(","))].join("\n") + "\n";
  mkdirSync("data", { recursive: true });
  writeFileSync(out, csv);
  console.log(`${current.length} current full-member players since ${since}; ${current.length - missing.length} with Cricinfo ids written to ${out}.`);
  if (missing.length) console.log(`No Cricinfo id (kept approximate): ${missing.map((p) => p.name).join(", ")}`);
  return { total: current.length, withIds: current.length - missing.length, out };
}

if (process.argv[1]?.endsWith("play-list.ts")) {
  const i = process.argv.indexOf("--since");
  buildCurrentList(i > 0 ? process.argv[i + 1] : undefined).catch((e) => { console.error(e); process.exit(1); });
}
