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
import { aggregateZips, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { parsePeopleCsv } from "../src/ingest/people";
import { LEGEND_CRICINFO_IDS } from "../src/play/legendIds";
import { pickNames } from "../src/play/names";
import { sumTotals, type FormatTotals, type PlayerTotals } from "../src/ingest/cricsheet";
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
  ["Allan Donald", null, [330, 272, 0], null],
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

const parts = (t: FormatTotals): Parts => [t.test, t.odi, t.t20i];
/** [display name, runs, wickets, sources, alias?, as-of date?, full legal name?] */
type Row = [string, Parts | null, Parts | null, string, string?, string?, string?];
/** Build a row, dropping empty trailing optional fields to keep the file small. */
function row(name: string, r: Parts | null, w: Parts | null, src: string, alias = "", asOf = "", legal = ""): Row {
  const out: Row = [name, r, w, src, alias, asOf, legal];
  while (out.length > 4 && !out[out.length - 1]) out.pop();
  return out;
}

/** Names from `npm run fetch:names` (data/player-names.json), keyed by Cricinfo id. */
type NameMap = Record<string, { label: string | null; legal: string | null }>;
function loadNames(file: string): NameMap {
  if (!existsSync(file)) return {};
  return (JSON.parse(readFileSync(file, "utf8")) as { players: NameMap }).players;
}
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
  const names = loadNames("data/player-names.json");
  const people = parsePeopleCsv(await loadPeopleCsv());
  const namesOf = (cricsheetId: string | undefined, legendName?: string) => {
    const id = cricsheetId ? people.get(cricsheetId)?.cricinfoId : legendName ? LEGEND_CRICINFO_IDS[legendName] : undefined;
    return id ? names[id] : undefined;
  };
  const checked = loadCheckedLegends("data/legends-verified.json");
  const agg = aggregateZips(await loadZips(files), ["male"]);
  const career = (p: PlayerTotals) => sumTotals(p.runs) + sumTotals(p.wickets) * 20;
  const players = [...agg.players.values()].filter((p) => sumTotals(p.runs) > 0 || sumTotals(p.wickets) > 0 || verified.has(p.externalId));
  const verifiedRow = (display: string, alias: string, v: ScrapedPlayer, legal: string | null): Row => {
    const r = nz(parts(v.runs)), w = nz(parts(v.wickets));
    return row(display, r, w, (r ? "c" : "-") + (w ? "c" : "-"), alias, v.fetchedAt.slice(0, 10), legal ?? "");
  };

  // Resolve each legend's Cricsheet entry. Where two people share a scorecard
  // name, the one with the bigger career is taken. Verified Cricinfo figures
  // beat both the memory list and Cricsheet.
  const byName = new Map<string, PlayerTotals[]>();
  for (const p of players) byName.set(p.name, [...(byName.get(p.name) ?? []), p]);
  const replaced = new Set<string>();
  const rows: Row[] = [];
  let used = 0;
  for (const [name, runs, wkts, csName] of LEGENDS) {
    let cs: PlayerTotals | undefined;
    if (csName) {
      const cands = byName.get(csName);
      if (!cands?.length) throw new Error(`Legend mapping not found in Cricsheet: ${name} -> ${csName}`);
      cs = [...cands].sort((a, b) => career(b) - career(a))[0]!;
      replaced.add(cs.externalId);
    }
    const legal = pickNames(name, name, namesOf(cs?.externalId, name)?.legal ?? null).legal;
    const v = cs && verified.get(cs.externalId);
    if (v && cs) { rows.push(verifiedRow(name, cs.name, v, legal)); used++; continue; }
    // Per statistic: checked by web search ("v"), else typed from memory ("m"),
    // else approximate Cricsheet ("a"). A checked all-zero line means "none".
    const c = checked.players[name];
    const pick = (chk: Parts | null | undefined, mem: Parts | null, cst: FormatTotals | undefined): [Parts | null, string] =>
      chk ? [nz(chk), nz(chk) ? "v" : "-"]
      : mem ? [mem, "m"]
      : cst && sumTotals(cst) > 0 ? [parts(cst), "a"] : [null, "-"];
    const [r, rs] = pick(c?.runs, runs, cs?.runs);
    const [w, ws] = pick(c?.wickets, wkts, cs?.wickets);
    const anyChecked = rs === "v" || ws === "v";
    rows.push(row(name, r, w, rs + ws, csName ?? "", anyChecked ? checked.checked : "", legal ?? ""));
  }

  // Everyone else from Cricsheet (verified figures and full names where we have
  // them). Repeated display names get a numbered suffix, the bigger career
  // keeping the plain name.
  const rest = players.filter((p) => !replaced.has(p.externalId)).sort((a, b) => career(b) - career(a));
  const seen = new Map<string, number>(rows.map((r) => [r[0].toLowerCase(), 1]));
  const unique = (base: string) => {
    const k = base.toLowerCase(), n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n === 1 ? base : `${base} (${n})`;
  };
  let named = 0, withLegal = 0;
  for (const p of rest) {
    const n = namesOf(p.externalId);
    const v = verified.get(p.externalId);
    const { name, legal } = pickNames(p.name, v?.name ?? n?.label ?? null, n?.legal ?? null);
    if (name !== p.name) named++;
    if (legal) withLegal++;
    const alias = name !== p.name ? p.name : "";
    if (v) { rows.push(verifiedRow(unique(name), p.name, v, legal)); used++; continue; }
    const r = sumTotals(p.runs) > 0 ? parts(p.runs) : null;
    const w = sumTotals(p.wickets) > 0 ? parts(p.wickets) : null;
    rows.push(row(unique(name), r, w, (r ? "a" : "-") + (w ? "a" : "-"), alias, "", legal ?? ""));
  }

  mkdirSync("play", { recursive: true });
  const out = JSON.stringify({ cutoff: agg.cutoffDate, players: rows });
  writeFileSync("play/players.json", out);
  console.log(`Wrote ${rows.length} players (${LEGENDS.length} legends, ${used} with verified Cricinfo figures) to play/players.json, ` +
    `${(out.length / 1024).toFixed(0)} KB, Cricsheet cutoff ${agg.cutoffDate}.`);
  console.log(`Names: ${named} of ${rest.length} players now show their common name; ${withLegal} have a full legal name ` +
    `(legends: ${rows.slice(0, LEGENDS.length).filter((x) => x[6]).length} of ${LEGENDS.length}).`);
  if (verified.size > used) console.log(`${verified.size - used} verified players were not matched to a Cricsheet player.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
