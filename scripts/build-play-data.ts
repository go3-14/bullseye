/**
 * Build play/players.json for the phone game (play/index.html).
 *
 *   npm run build:play                     # downloads Cricsheet archives
 *   npm run build:play -- --file a.zip ... # or use local archives
 *
 * Sources:
 *   - Cricsheet men's internationals (Test, ODI, T20I). These totals are
 *     APPROXIMATE: Cricsheet only has matches with ball-by-ball records, so
 *     older careers are undercounted and some modern matches are missing.
 *   - LEGENDS below: retired players' final career totals typed from memory,
 *     not verified against a database. They replace the matching Cricsheet
 *     entries for the statistics they cover.
 *
 *   - Verified Cricinfo figures from data/scraped/stats.json (written by
 *     `npm run scrape`, normally via `npm run play:refresh`), when present.
 *     They take priority over both of the above.
 *
 * Output: { cutoff, players: [[name, runs|null, wickets|null, sources, alias?, asOf?]] }
 *   runs / wickets: [test, odi, t20i]
 *   sources: two characters, runs then wickets: "c" Cricinfo, "v" checked by web search
 *     (data/legends-verified.json), "m" from memory, "a" approximate (Cricsheet), "-" none.
 *   alias: Cricsheet scorecard name for verified players (searchable); asOf: Cricinfo fetch date.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { aggregateZips, forEachMatch, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { parsePeopleCsv } from "../src/ingest/people";
import { LEGEND_CRICINFO_IDS } from "../src/play/legendIds";
import { cleanLabel, pickNames } from "../src/play/names";
import { pickStat } from "../src/play/merge";
import { BOWLER_WICKET_KINDS, formatOf, sumTotals, type FormatTotals, type PlayerTotals } from "../src/ingest/cricsheet";
import { parseScrapedFile } from "../src/scrape/loadPlan";
import type { ScrapedPlayer } from "../src/scrape/types";

type Parts = [number, number, number];

/** [name, runs, wickets, Cricsheet scorecard name or null when not in Cricsheet / not the same person] */
const LEGENDS: [string, Parts | null, Parts | null, string | null][] = [
  ["Sachin Tendulkar", [15921, 18426, 10], null, "SR Tendulkar"],
  ["Ricky Ponting", [13378, 13704, 401], null, "RT Ponting"],
  ["Kumar Sangakkara", [12400, 14234, 1382], null, "KC Sangakkara"],
  ["Jacques Kallis", [13289, 11579, 666], [292, 273, 11], "JH Kallis"],
  ["Rahul Dravid", [13288, 10889, 31], null, "R Dravid"],
  ["Brian Lara", [11953, 10405, 0], null, "BC Lara"],
  ["Mahela Jayawardene", [11814, 12650, 1493], null, "DPMD Jayawardene"],
  ["Shivnarine Chanderpaul", [11867, 8778, 343], null, "S Chanderpaul"],
  ["Allan Border", [11174, 6524, 0], null, null],
  ["Steve Waugh", [10927, 7569, 0], null, "SR Waugh"],
  ["Sunil Gavaskar", [10122, 3092, 0], null, null],
  ["Younis Khan", [10099, 7249, 442], null, "Younis Khan"],
  ["Alastair Cook", [12472, 3204, 61], null, "AN Cook"],
  ["MS Dhoni", [4876, 10773, 1617], null, "MS Dhoni"],
  ["Sourav Ganguly", [7212, 11363, 0], null, "SC Ganguly"],
  ["Virender Sehwag", [8586, 8273, 394], null, "V Sehwag"],
  ["VVS Laxman", [8781, 2338, 0], null, "VVS Laxman"],
  ["Gautam Gambhir", [4154, 5238, 932], null, "G Gambhir"],
  ["Shikhar Dhawan", [2315, 6793, 1759], null, "S Dhawan"],
  ["David Warner", [8786, 6932, 3277], null, "DA Warner"],
  ["AB de Villiers", [8765, 9577, 1672], null, "AB de Villiers"],
  ["Hashim Amla", [9282, 8113, 1277], null, "HM Amla"],
  ["Chris Gayle", [7214, 10480, 1899], null, "CH Gayle"],
  ["Inzamam-ul-Haq", [8830, 11739, 0], null, "Inzamam-ul-Haq"],
  ["Javed Miandad", [8832, 7381, 0], null, null],
  ["Viv Richards", [8540, 6721, 0], null, null],
  ["Don Bradman", [6996, 0, 0], null, null],
  ["Kevin Pietersen", [8181, 4440, 1176], null, "KP Pietersen"],
  ["Ian Bell", [7727, 3544, 188], null, "IR Bell"],
  ["Eoin Morgan", [700, 6957, 2458], null, "EJG Morgan"],
  ["Shahid Afridi", [1716, 8064, 1416], [48, 395, 98], "Shahid Afridi"],
  ["Misbah-ul-Haq", [5222, 5122, 788], null, "Misbah-ul-Haq"],
  ["Michael Clarke", [8643, 7981, 488], null, "MJ Clarke"],
  ["Matthew Hayden", [8625, 6133, 308], null, "ML Hayden"],
  ["Adam Gilchrist", [5570, 9619, 272], null, "AC Gilchrist"],
  ["Michael Hussey", [6235, 5442, 721], null, "MEK Hussey"],
  ["Graeme Smith", [9265, 6989, 982], null, "GC Smith"],
  ["Ross Taylor", [7683, 8607, 1909], null, "LRPL Taylor"],
  ["Brendon McCullum", [6453, 6083, 2140], null, "BB McCullum"],
  ["Mohammad Azharuddin", [6215, 9378, 0], null, null],
  ["Mark Waugh", [8029, 8500, 0], null, null],
  ["Ian Botham", [5200, 2113, 0], [383, 145, 0], null],
  ["Graham Gooch", [8900, 4290, 0], null, null],
  ["Mike Atherton", [7728, 4541, 0], null, null],
  ["Kapil Dev", [5248, 3783, 0], [434, 253, 0], null],
  ["Wasim Akram", [2898, 3717, 0], [414, 502, 0], "Wasim Akram"],
  ["Imran Khan", [3807, 3709, 0], [362, 182, 0], null],
  ["Shane Warne", [3154, 194, 0], [708, 293, 0], "SK Warne"],
  ["Muttiah Muralitharan", null, [800, 534, 13], "M Muralitharan"],
  ["Anil Kumble", null, [619, 337, 0], "A Kumble"],
  ["Glenn McGrath", null, [563, 381, 0], "GD McGrath"],
  ["Waqar Younis", null, [373, 416, 0], "Waqar Younis"],
  ["Brett Lee", null, [310, 380, 28], "B Lee"],
  ["Dale Steyn", null, [439, 196, 64], "DW Steyn"],
  ["James Anderson", null, [704, 269, 18], "JM Anderson"],
  ["Stuart Broad", null, [604, 178, 65], "SCJ Broad"],
  ["Harbhajan Singh", null, [417, 269, 25], "Harbhajan Singh"],
  ["Zaheer Khan", null, [311, 282, 17], "Z Khan"],
  ["Shaun Pollock", null, [421, 393, 12], "SM Pollock"],
  ["Chaminda Vaas", null, [355, 400, 2], "WPUJC Vaas"],
  ["Courtney Walsh", null, [519, 227, 0], null],
  ["Curtly Ambrose", null, [405, 225, 0], null],
  ["Allan Donald", null, [330, 272, 0], "AA Donald"],
  ["Shoaib Akhtar", null, [178, 247, 19], "Shoaib Akhtar"],
  ["Richard Hadlee", null, [431, 158, 0], null],
  ["Dennis Lillee", null, [355, 103, 0], null],
  ["Ravichandran Ashwin", null, [537, 156, 72], "R Ashwin"],
  ["Lasith Malinga", null, [101, 338, 107], "SL Malinga"],
  ["Saeed Ajmal", null, [178, 184, 85], "Saeed Ajmal"],
  ["Daniel Vettori", null, [362, 305, 38], "DL Vettori"],
  ["Rangana Herath", null, [433, 74, 11], "HMRKB Herath"],
  ["Graeme Swann", null, [255, 104, 51], "GP Swann"],
  ["Imran Tahir", null, [57, 173, 63], "Imran Tahir"],
  ["Saqlain Mushtaq", null, [208, 288, 0], "Saqlain Mushtaq"],
  ["Javagal Srinath", null, [236, 315, 0], "J Srinath"],
  ["Ajit Agarkar", null, [58, 288, 3], "AB Agarkar"],
  ["Irfan Pathan", null, [100, 173, 28], "IK Pathan"],
  ["Jason Gillespie", null, [259, 142, 0], "JN Gillespie"],
  ["Chris Cairns", null, [218, 201, 0], "CL Cairns"],
  ["Bob Willis", null, [325, 80, 0], null],
  ["Abdul Qadir", null, [236, 132, 0], null],
];

/** Legends whose name is shared by other listed players: their Wikipedia article, set by hand. */
const LEGEND_WIKI_TITLES: Record<string, string> = { "Imran Khan": "Imran Khan" };

const parts = (t: FormatTotals): Parts => [t.test, t.odi, t.t20i];
/** [display name, runs, wickets, sources, alias?, as-of date?, full legal name?] */
type Row = [string, Parts | null, Parts | null, string, string?, string?, string?];
/** Build a row, dropping empty trailing optional fields to keep the file small. */
function row(name: string, r: Parts | null, w: Parts | null, src: string, alias = "", asOf = "", legal = ""): Row {
  const out: Row = [name, r, w, src, alias, asOf, legal];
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
const nz = (p: Parts | null): Parts | null => (p && p[0] + p[1] + p[2] > 0 ? p : null);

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
  const weightOf = (r: Parts | null, w: Parts | null) => (r ? r[0] + r[1] + r[2] : 0) + (w ? w[0] + w[1] + w[2] : 0) * 20;

  interface Out { base: string; r: Parts | null; w: Parts | null; src: string; alias: string; asof: string; legal: string | null;
    weight: number; legend: boolean; ballR: Parts | null; ballW: Parts | null; fixed: boolean; csId?: string }
  const outs: Out[] = [];
  let used = 0;

  // 1. Legends. Each statistic: Cricinfo > checked > Wikipedia list > memory > Cricsheet.
  const byName = new Map<string, PlayerTotals[]>();
  for (const p of players) byName.set(p.name, [...(byName.get(p.name) ?? []), p]);
  const replaced = new Set<string>();
  for (const [name, runs, wkts, csName] of LEGENDS) {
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
    const [r, rs] = pickStat({ scraped: v ? parts(v.runs) : undefined, checked: c?.runs ?? undefined, list: addParts(listParts(le, "runs"), comp?.runs), memory: runs, ball: cs ? parts(cs.runs) : null });
    const [w, ws] = pickStat({ scraped: v ? parts(v.wickets) : undefined, checked: c?.wickets ?? undefined, list: addParts(listParts(le, "wickets"), comp?.wickets), memory: wkts, ball: cs ? parts(cs.wickets) : null });
    const src = rs + ws;
    const legal = pickNames(name, name, n?.legal ?? (n?.wiki ? titles[n.wiki] ?? null : null)).legal;
    const asof = src.includes("c") ? v!.fetchedAt.slice(0, 10) : src.includes("v") ? checked.checked : "";
    outs.push({ base: name, r, w, src, alias: csName ?? "", asof, legal, weight: Infinity, legend: true, ballR: null, ballW: null, fixed: true });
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
      legal, weight: weightOf(r, w), legend: false, ballR: parts(p.runs), ballW: parts(p.wickets), fixed: !!v, csId: p.externalId });
  }

  // 3. Players only in the Wikipedia lists (Afghanistan, everyone before ball-by-ball records, ...).
  let added = 0, mergedByName = 0;
  for (const [title, le] of Object.entries(lists.players)) {
    if (usedTitles.has(title)) continue;
    const base = title.startsWith("~") ? le.name : cleanLabel(title) ?? le.name;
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
      Object.assign(o, { r, w, src: rs + ws, weight: weightOf(r, w), legal: o.legal ?? pickNames(base, base, titles[title] ?? null).legal });
      unmatchedByName.set(base.toLowerCase(), -1);
      usedTitles.add(title);
      mergedByName++;
      continue;
    }
    const [r, rs] = pickStat({ list: listParts(le, "runs") });
    const [w, ws] = pickStat({ list: listParts(le, "wickets") });
    if (!r && !w) continue;
    outs.push({ base, r, w, src: rs + ws, alias: le.name !== base ? le.name : "", asof: "", legal: pickNames(base, base, titles[title] ?? null).legal,
      weight: weightOf(r, w), legend: false, ballR: null, ballW: null, fixed: false });
    usedTitles.add(title);
    added++;
  }

  // 4. Order (legends first, then biggest careers) and unique display names.
  const ordered = [...outs.filter((o) => o.legend), ...outs.filter((o) => !o.legend).sort((a, b) => b.weight - a.weight)];
  const seen = new Map<string, number>();
  const rows: Row[] = ordered.map((o) => {
    const k = o.base.toLowerCase(), n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return row(n === 1 ? o.base : `${o.base} (${n})`, o.r, o.w, o.src, o.alias, o.asof, o.legal ?? "");
  });

  mkdirSync("play", { recursive: true });
  const out = JSON.stringify({ cutoff: agg.cutoffDate, listsFetched: lists.fetched, players: rows });
  writeFileSync("play/players.json", out);
  const count = (code: string) => rows.filter((x) => x[3].includes(code)).length;
  console.log(`Wrote ${rows.length} players to play/players.json, ${(out.length / 1024).toFixed(0)} KB. ` +
    `Wikipedia lists: ${usedTitles.size} matched (${mergedByName} by name), ${added} added that Cricsheet lacks.`);
  console.log(`Rows using: Cricinfo ${count("c")}, checked ${count("v")}, Wikipedia list ${count("w")}, memory ${count("m")}, ball-by-ball only ${count("a")}.`);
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
