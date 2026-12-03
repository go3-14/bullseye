/**
 * Build apps/phone/public/players.json for the phone game.
 *
 *   npm run build:play                     # downloads Cricsheet archives
 *   npm run build:play -- --file a.zip ... # or use local archives
 *
 * Sources:
 *   - Cricsheet men's internationals (Test, ODI, T20I). These totals are
 *     APPROXIMATE: Cricsheet only has matches with ball-by-ball records, so
 *     older careers are undercounted and some modern matches are missing.
 *   - Wikipedia's per-country lists (data/wiki-lists/players.json).
 *   - Retired greats (src/play/legendIds.ts) with web-checked figures
 *     (data/legends-verified.json).
 *
 *   - Verified Cricinfo figures from data/scraped/stats.json (written by
 *     `npm run scrape`, normally via `npm run play:refresh`), when present.
 *     They take priority over all of the above.
 *
 * Relative paths (including --file and --scraped) are from packages/pipeline.
 *
 * Output: { cutoff, listsFetched, teams, players: [[name, runs|null, wickets|null, sources, alias?, asOf?, legalName?, team?, lastYear?]] }
 *   runs / wickets: [test, odi, t20i]
 *   sources: two characters, runs then wickets: "c" Cricinfo, "v" checked by web search
 *     (data/legends-verified.json), "w" Wikipedia list, "a" approximate (Cricsheet), "-" none.
 *   alias: Cricsheet scorecard name for verified players (searchable); asOf: Cricinfo fetch date.
 *   team: index into `teams` (0 = unknown) of the countries in the Wikipedia lists, e.g. "India";
 *   lastYear: their last international year there.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { aggregateZips, forEachMatch, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { parsePeopleCsv } from "../src/ingest/people";
import { LEGEND_CRICINFO_IDS, LEGENDS, LEGEND_WIKI_TITLES } from "../src/play/legendIds";
import { cleanLabel, pickNames } from "../src/play/names";
import { pickStat, type Parts } from "../src/play/merge";
import { BOWLER_WICKET_KINDS, formatOf, sumTotals, type FormatTotals, type PlayerTotals } from "../src/ingest/cricsheet";
import { parseScrapedFile } from "../src/scrape/loadPlan";
import type { ScrapedPlayer } from "../src/scrape/types";

const OUT = "../../apps/phone/public/players.json";
const parts = (t: FormatTotals): Parts => [t.test, t.odi, t.t20i];
/** [display name, runs, wickets, sources, alias?, as-of date?, full legal name?, team?, last year?] */
type Row = [string, Parts | null, Parts | null, string, string?, string?, string?, number?, number?];
/** Build a row, dropping empty trailing optional fields to keep the file small. */
function row(name: string, r: Parts | null, w: Parts | null, src: string, alias = "", asOf = "", legal = "", team = 0, last = 0): Row {
  const out: Row = [name, r, w, src, alias, asOf, legal, team, last];
  while (out.length > 4 && !out[out.length - 1]) out.pop();
  return out;
}

/** Names from `npm run fetch:names` (data/player-names.json): by Cricinfo id, plus legal names by article title. */
type NameMap = Record<string, { label: string | null; legal: string | null; wiki?: string | null }>;
function loadNames(file: string): { players: NameMap; titles: Record<string, string | null> } {
  if (!existsSync(file)) return { players: {}, titles: {} };
  const d = JSON.parse(readFileSync(file, "utf8")) as { players: NameMap; titles?: Record<string, string | null> };
  return { players: d.players, titles: d.titles ?? {} };
}

/** Wikipedia per-country list figures from `npm run fetch:lists` (data/wiki-lists/players.json). */
interface WikiFig { matches: number; runs: number; wickets: number }
interface WikiEntry { name: string; countries: string[]; last?: number; test?: WikiFig; odi?: WikiFig; t20i?: WikiFig }
function loadWikiLists(file: string): { fetched: string; players: Record<string, WikiEntry> } {
  if (!existsSync(file)) return { fetched: "", players: {} };
  return JSON.parse(readFileSync(file, "utf8")) as { fetched: string; players: Record<string, WikiEntry> };
}
const listParts = (e: WikiEntry | undefined, stat: "runs" | "wickets"): Parts | null =>
  e ? [e.test?.[stat] ?? 0, e.odi?.[stat] ?? 0, e.t20i?.[stat] ?? 0] : null;

/**
 * Runs and wickets for composite teams (ICC World XI, Asia XI, Africa XI). These
 * are official internationals, but per-country lists leave them out, so they are
 * added back from Cricsheet (which covers every such match, all from 2005 on).
 */
const COMPOSITE = new Set(["ICC World XI", "World XI", "Asia XI", "Africa XI"]);
type Inn = { team?: string; super_over?: boolean; overs?: { deliveries?: { batter?: string; bowler?: string; runs?: { batter?: number }; wickets?: { kind?: string }[] }[] }[] };
function compositeTotals(zips: Uint8Array[]): Map<string, { runs: Parts; wickets: Parts }> {
  const out = new Map<string, { runs: Parts; wickets: Parts }>();
  const idx = { test: 0, odi: 1, t20i: 2 } as const;
  forEachMatch(zips, (m) => {
    const i = m.info as (NonNullable<typeof m.info> & { teams?: string[] }) | undefined;
    if (!i || i.gender !== "male" || !i.teams?.some((t) => COMPOSITE.has(t))) return;
    const f = formatOf(i);
    if (!f) return;
    const people = i.registry?.people ?? {};
    const get = (name: string) => {
      const id = people[name];
      if (!id) return null;
      const e = out.get(id) ?? { runs: [0, 0, 0] as Parts, wickets: [0, 0, 0] as Parts };
      out.set(id, e);
      return e;
    };
    for (const inn of (m.innings ?? []) as Inn[]) {
      if (inn.super_over) continue;
      const battingComposite = COMPOSITE.has(inn.team ?? "");
      for (const o of inn.overs ?? []) for (const d of o.deliveries ?? []) {
        if (battingComposite && d.batter && d.runs?.batter) { const e = get(d.batter); if (e) e.runs[idx[f]] += d.runs.batter; }
        if (!battingComposite && d.bowler) for (const w of d.wickets ?? []) if (w.kind && BOWLER_WICKET_KINDS.has(w.kind)) { const e = get(d.bowler); if (e) e.wickets[idx[f]] += 1; }
      }
    }
  });
  return out;
}
const addParts = (a: Parts | null, b: Parts | undefined): Parts | null => (a && b ? (a.map((v, i) => v + b[i]!) as Parts) : a);

/** Legends' figures checked by web search (data/legends-verified.json). Null fields were not verified. */
interface CheckedLegends {
  checked: string;
  players: Record<string, { runs: Parts | null; wickets: Parts | null }>;
}
function loadCheckedLegends(file: string): CheckedLegends {
  if (!existsSync(file)) return { checked: "", players: {} };
  return JSON.parse(readFileSync(file, "utf8")) as CheckedLegends;
}

/** Verified Cricinfo figures from `npm run scrape`, keyed by Cricsheet id. Missing file: none. */
function loadVerified(file: string): Map<string, ScrapedPlayer> {
  if (!existsSync(file)) return new Map();
  const f = parseScrapedFile(readFileSync(file, "utf8"));
  return new Map(f.players.filter((p) => p.cricsheetId).map((p) => [p.cricsheetId!, p]));
}

async function main() {
  const files: string[] = [];
  let scraped = "data/scraped/stats.json";
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--file") files.push(argv[++i] ?? "");
    else if (argv[i] === "--scraped") scraped = argv[++i] ?? scraped;
    else throw new Error(`Unknown argument: ${argv[i]}`);
  }

  const verified = loadVerified(scraped);
  const { players: names, titles } = loadNames("data/player-names.json");
  const lists = loadWikiLists("data/wiki-lists/players.json");
  const people = parsePeopleCsv(await loadPeopleCsv());
  const namesOf = (cricsheetId: string | undefined, legendName?: string) => {
    const id = cricsheetId ? people.get(cricsheetId)?.cricinfoId : legendName ? LEGEND_CRICINFO_IDS[legendName] : undefined;
    return id ? names[id] : undefined;
  };
  const checked = loadCheckedLegends("data/legends-verified.json");
  const zips = await loadZips(files);
  const agg = aggregateZips(zips, ["male"]);
  const composite = compositeTotals(zips);
  const career = (p: PlayerTotals) => sumTotals(p.runs) + sumTotals(p.wickets) * 20;
  const players = [...agg.players.values()].filter((p) => sumTotals(p.runs) > 0 || sumTotals(p.wickets) > 0 || verified.has(p.externalId));
  const usedTitles = new Set<string>();
  const listEntry = (title: string | null | undefined) => {
    if (!title || usedTitles.has(title) || !lists.players[title]) return undefined;
    usedTitles.add(title);
    return lists.players[title];
  };
  const teamOf = (le: WikiEntry | undefined) => ({ team: le?.countries.join(" and ") ?? "", last: le?.last ?? 0 });
  const weightOf = (r: Parts | null, w: Parts | null) => (r ? r[0] + r[1] + r[2] : 0) + (w ? w[0] + w[1] + w[2] : 0) * 20;

  interface Out { base: string; r: Parts | null; w: Parts | null; src: string; alias: string; asof: string; legal: string | null;
    weight: number; legend: boolean; ballR: Parts | null; ballW: Parts | null; csId?: string; team: string; last: number }
  const outs: Out[] = [];
  let used = 0;

  // 1. Legends. Each statistic: Cricinfo > checked > Wikipedia list > Cricsheet.
  const byName = new Map<string, PlayerTotals[]>();
  for (const p of players) byName.set(p.name, [...(byName.get(p.name) ?? []), p]);
  const replaced = new Set<string>();
  for (const [name, csName] of LEGENDS) {
    let cs: PlayerTotals | undefined;
    if (csName) {
      const cands = byName.get(csName);
      if (!cands?.length) throw new Error(`Legend mapping not found in Cricsheet: ${name} -> ${csName}`);
      cs = [...cands].sort((a, b) => career(b) - career(a))[0]!;
      replaced.add(cs.externalId);
    }
    const n = namesOf(cs?.externalId, name);
    // Legends link to their list entry by article title, or else by exactly one list title with their name.
    const byLegendName = Object.keys(lists.players).filter((t) => !usedTitles.has(t) && cleanLabel(t) === name);
    const le = listEntry(n?.wiki) ?? listEntry(LEGEND_WIKI_TITLES[name]) ?? (byLegendName.length === 1 ? listEntry(byLegendName[0]) : undefined);
    const v = cs ? verified.get(cs.externalId) : undefined;
    if (v) used++;
    const c = checked.players[name];
    const comp = cs ? composite.get(cs.externalId) : undefined;
    const [r, rs] = pickStat({ scraped: v ? parts(v.runs) : undefined, checked: c?.runs ?? undefined, list: addParts(listParts(le, "runs"), comp?.runs), ball: cs ? parts(cs.runs) : null });
    const [w, ws] = pickStat({ scraped: v ? parts(v.wickets) : undefined, checked: c?.wickets ?? undefined, list: addParts(listParts(le, "wickets"), comp?.wickets), ball: cs ? parts(cs.wickets) : null });
    const src = rs + ws;
    const legal = pickNames(name, name, n?.legal ?? (n?.wiki ? titles[n.wiki] ?? null : null)).legal;
    const asof = src.includes("c") ? v!.fetchedAt.slice(0, 10) : src.includes("v") ? checked.checked : "";
    outs.push({ base: name, r, w, src, alias: csName ?? "", asof, legal, weight: Infinity, legend: true, ballR: null, ballW: null, ...teamOf(le) });
  }

  // 2. Everyone in Cricsheet, raised to their Wikipedia list figures where matched by article title.
  const unmatchedByName = new Map<string, number>();
  for (const p of players.filter((x) => !replaced.has(x.externalId))) {
    const n = namesOf(p.externalId);
    const le = listEntry(n?.wiki);
    const v = verified.get(p.externalId);
    if (v) used++;
    const comp = composite.get(p.externalId);
    const [r, rs] = pickStat({ scraped: v ? parts(v.runs) : undefined, list: addParts(listParts(le, "runs"), comp?.runs), ball: parts(p.runs) });
    const [w, ws] = pickStat({ scraped: v ? parts(v.wickets) : undefined, list: addParts(listParts(le, "wickets"), comp?.wickets), ball: parts(p.wickets) });
    const { name, legal } = pickNames(p.name, v?.name ?? n?.label ?? null, n?.legal ?? (n?.wiki ? titles[n.wiki] ?? null : null));
    const src = rs + ws;
    if (!le && !v) {
      const k = name.toLowerCase();
      unmatchedByName.set(k, unmatchedByName.has(k) ? -1 : outs.length); // -1: ambiguous, never merge by name
    }
    outs.push({ base: name, r, w, src, alias: name !== p.name ? p.name : "", asof: src.includes("c") ? v!.fetchedAt.slice(0, 10) : "",
      legal, weight: weightOf(r, w), legend: false, ballR: parts(p.runs), ballW: parts(p.wickets), csId: p.externalId, ...teamOf(le) });
  }

  // 3. Players only in the Wikipedia lists (Afghanistan, everyone before ball-by-ball records, ...).
  let added = 0, mergedByName = 0;
  for (const [title, le] of Object.entries(lists.players)) {
    if (usedTitles.has(title)) continue;
    const base = title.startsWith("~") ? le.name : cleanLabel(title) ?? le.name;
    // Links in the lists sometimes point at another list page, not a player.
    if (/^List of /i.test(base)) continue;
    const idx = unmatchedByName.get(base.toLowerCase());
    // Only treat as the same person if the list player was active in the ball-by-ball era (2001 on)
    // and has played every format the ball-by-ball data has, so namesakes from earlier eras stay apart.
    const o0 = idx !== undefined && idx >= 0 ? outs[idx] : undefined;
    const fmts = [le.test, le.odi, le.t20i];
    const consistent = !!o0 && (le.last ?? 0) >= 2001 &&
      [0, 1, 2].every((i) => ((o0.ballR?.[i] ?? 0) === 0 && (o0.ballW?.[i] ?? 0) === 0) || !!fmts[i]);
    if (idx !== undefined && idx >= 0 && consistent) {
      // Same name as exactly one unmatched Cricsheet player: the same person (link titles can differ from Wikidata's).
      const o = outs[idx]!;
      const comp = o.csId ? composite.get(o.csId) : undefined;
      const [r, rs] = pickStat({ list: addParts(listParts(le, "runs"), comp?.runs), ball: o.ballR });
      const [w, ws] = pickStat({ list: addParts(listParts(le, "wickets"), comp?.wickets), ball: o.ballW });
      Object.assign(o, { r, w, src: rs + ws, weight: weightOf(r, w), legal: o.legal ?? pickNames(base, base, titles[title] ?? null).legal, ...teamOf(le) });
      unmatchedByName.set(base.toLowerCase(), -1);
      usedTitles.add(title);
      mergedByName++;
      continue;
    }
    const [r, rs] = pickStat({ list: listParts(le, "runs") });
    const [w, ws] = pickStat({ list: listParts(le, "wickets") });
    if (!r && !w) continue;
    outs.push({ base, r, w, src: rs + ws, alias: le.name !== base ? le.name : "", asof: "", legal: pickNames(base, base, titles[title] ?? null).legal,
      weight: weightOf(r, w), legend: false, ballR: null, ballW: null, ...teamOf(le) });
    usedTitles.add(title);
    added++;
  }

  // 4. Order (legends first, then biggest careers) and unique display names.
  // The same person reached twice (same name and identical figures) is kept once.
  const twice = new Set<string>();
  const ordered = [...outs.filter((o) => o.legend), ...outs.filter((o) => !o.legend).sort((a, b) => b.weight - a.weight)].filter((o) => {
    const k = JSON.stringify([o.base.toLowerCase(), o.r, o.w]);
    return twice.has(k) ? false : (twice.add(k), true);
  });
  // Namesakes get "(2)", "(3)", ...; skipping any name already taken, such as a player listed as "Muhammad Usman (3)".
  const taken = new Set(ordered.map((o) => o.base.toLowerCase()));
  const teams = ["", ...new Set(ordered.map((o) => o.team).filter(Boolean))];
  const teamIndex = new Map(teams.map((t, i) => [t, i]));
  const seen = new Map<string, number>();
  const rows: Row[] = ordered.map((o) => {
    const k = o.base.toLowerCase();
    let n = seen.get(k) ?? 0, name = o.base;
    do { n++; name = n === 1 ? o.base : `${o.base} (${n})`; } while (n > 1 && taken.has(name.toLowerCase()));
    seen.set(k, n);
    if (n > 1) taken.add(name.toLowerCase());
    return row(name, o.r, o.w, o.src, o.alias, o.asof, o.legal ?? "", teamIndex.get(o.team) ?? 0, o.last);
  });

  mkdirSync(dirname(OUT), { recursive: true });
  const out = JSON.stringify({ cutoff: agg.cutoffDate, listsFetched: lists.fetched, teams, players: rows });
  writeFileSync(OUT, out);
  const count = (code: string) => rows.filter((x) => x[3].includes(code)).length;
  console.log(`Wrote ${rows.length} players to ${OUT}, ${(out.length / 1024).toFixed(0)} KB. ` +
    `Wikipedia lists: ${usedTitles.size} matched (${mergedByName} by name), ${added} added that Cricsheet lacks.`);
  console.log(`Rows using: Cricinfo ${count("c")}, checked ${count("v")}, Wikipedia list ${count("w")}, ball-by-ball only ${count("a")}.`);
  console.log(`With a full legal name: ${rows.filter((x) => x[6]).length}. Verified Cricinfo players used: ${used}/${verified.size}.`);

  // 5. Coverage report: the all-time top of each format by runs and by wickets.
  const fmts = ["Test", "ODI", "T20I"];
  for (const [stat, col] of [["runs", 1], ["wickets", 2]] as const) {
    for (let f = 0; f < 3; f++) {
      const val = (x: Row) => (x[col] as Parts)[f] ?? 0;
      const top = rows.filter((x) => x[col]).sort((a, b) => val(b) - val(a)).slice(0, 250);
      const last = top.at(-1);
      console.log(`  Top 250 ${fmts[f]} ${stat}: #1 ${top[0]?.[0]} ${(top[0]?.[col] as Parts)?.[f]}, #250 ${last?.[0]} ${(last?.[col] as Parts)?.[f]}`);
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
