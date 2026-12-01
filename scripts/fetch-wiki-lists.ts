/**
 * Fetch Wikipedia's per-country international player lists and turn them into
 * per-player career figures (runs and wickets per format, summed across
 * countries for players who represented two teams).
 *
 *   npm run fetch:lists
 *
 * Pages are cached in data/cache/wiki-lists/ (gitignored), so a rerun after a
 * rate-limit stop continues where it left off. Output: data/wiki-lists/players.json
 * Source: English Wikipedia (CC BY-SA). Requests identify the project with its
 * public repository as contact, as Wikimedia asks of automated clients.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { loadZips } from "../src/ingest/download";
import { chunk } from "../src/ingest/plan";
import { parseListTables } from "../src/play/wikiLists";

const UA = "cricket-game-personal/0.1 (https://github.com/go3-14/cricket-game)";
const API = "https://en.wikipedia.org/w/api.php";
const CACHE = "data/cache/wiki-lists";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Format = "test" | "odi" | "t20i";

const FULL = ["Afghanistan", "Australia", "Bangladesh", "England", "India", "Ireland", "New Zealand", "Pakistan", "South Africa", "Sri Lanka", "West Indies", "Zimbabwe"];
const ODI_ASSOCIATES = ["Netherlands", "Scotland", "Kenya", "Canada", "United Arab Emirates", "Nepal", "Namibia", "United States", "Oman", "Papua New Guinea", "Hong Kong", "Bermuda", "East Africa"];
const RENAME: Record<string, string> = { "United States of America": "United States", "U.S.A.": "United States" };

class Refused extends Error {}
async function api(params: Record<string, string>): Promise<any> {
  const url = API + "?" + new URLSearchParams({ ...params, format: "json", formatversion: "2", maxlag: "5" });
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    if (res.status === 429 || res.status >= 500) {
      const ra = Number(res.headers.get("retry-after"));
      const wait = (Number.isFinite(ra) && ra > 0 ? ra : 20 * (attempt + 1)) * 1000;
      console.log(`  HTTP ${res.status}, waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
  throw new Refused("Wikipedia keeps refusing");
}

function variants(country: string, format: Format): string[] {
  if (format === "test") return [`List of ${country} Test cricketers`];
  if (format === "odi") return [`List of ${country} ODI cricketers`, `List of ${country} One Day International cricketers`];
  return [`List of ${country} Twenty20 International cricketers`, `List of ${country} T20I cricketers`];
}

async function main() {
  // Countries: full members, ODI associates, and every men's T20I team in Cricsheet.
  const t20Teams = new Set<string>();
  const t20zip = (await loadZips([]))[2]!;
  for (const d of Object.values(unzipSync(t20zip, { filter: (f) => f.name.endsWith(".json") }))) {
    const i = JSON.parse(strFromU8(d)).info;
    if (i.gender === "male" && i.team_type === "international") for (const t of i.teams ?? []) t20Teams.add(RENAME[t] ?? t);
  }
  t20Teams.delete("ICC World XI");
  for (const c of FULL) t20Teams.add(c);
  const wanted: { country: string; format: Format }[] = [
    ...FULL.map((country) => ({ country, format: "test" as Format })),
    ...[...FULL, ...ODI_ASSOCIATES].map((country) => ({ country, format: "odi" as Format })),
    ...[...t20Teams].sort().map((country) => ({ country, format: "t20i" as Format })),
  ];

  // Resolve which candidate titles exist (50 per request, following redirects).
  const candidates = [...new Set(wanted.flatMap((w) => variants(w.country, w.format)))];
  const resolved = new Map<string, string>();
  for (const part of chunk(candidates, 50)) {
    const d = await api({ action: "query", titles: part.join("|"), redirects: "1" });
    const back = new Map<string, string>(part.map((t) => [t, t]));
    for (const n of d.query?.normalized ?? []) back.set(n.to, back.get(n.from) ?? n.from);
    for (const r of d.query?.redirects ?? []) back.set(r.to, back.get(r.from) ?? r.from);
    for (const p of d.query?.pages ?? []) if (!p.missing) resolved.set(back.get(p.title) ?? p.title, p.title);
    await sleep(2000);
  }
  const pages: { country: string; format: Format; title: string }[] = [];
  const seen = new Set<string>();
  for (const w of wanted) {
    const title = variants(w.country, w.format).map((v) => resolved.get(v)).find(Boolean);
    if (title && !seen.has(title)) { seen.add(title); pages.push({ ...w, title }); }
  }
  console.log(`${pages.length} list pages found (${wanted.length} country/format combinations tried).`);

  // Fetch (cached) and parse.
  mkdirSync(CACHE, { recursive: true });
  const players = new Map<string, { name: string; countries: string[]; last: number; test?: Fig; odi?: Fig; t20i?: Fig }>();
  type Fig = { matches: number; runs: number; wickets: number };
  const pageReport: { country: string; format: Format; title: string; rows: number }[] = [];
  const parsed: { p: (typeof pages)[number]; rows: ReturnType<typeof parseListTables> }[] = [];
  let stopped = false;
  for (const p of pages) {
    const file = `${CACHE}/${p.format}__${p.country.replace(/[^A-Za-z]+/g, "_")}.html`;
    if (!existsSync(file)) {
      if (stopped) continue;
      try {
        const d = await api({ action: "parse", page: p.title, prop: "text", redirects: "1" });
        writeFileSync(file, d.parse?.text ?? "");
      } catch (e) {
        if (!(e instanceof Refused)) throw e;
        console.log("Wikipedia keeps refusing; stopping fetches. Run again later to continue (pages are cached).");
        stopped = true;
        continue;
      }
      await sleep(2500);
    }
    const rows = parseListTables(readFileSync(file, "utf8"));
    parsed.push({ p, rows });
    pageReport.push({ ...p, rows: rows.length });
  }

  // Lists sometimes link a player through a redirect or another title; resolve every
  // link to its real article so one person's formats end up together (cached).
  const redirectFile = `${CACHE}/redirects.json`;
  const canon: Record<string, string> = existsSync(redirectFile) ? JSON.parse(readFileSync(redirectFile, "utf8")) : {};
  const linkTitles = [...new Set(parsed.flatMap((x) => x.rows.map((r) => r.title)).filter((t) => !t.startsWith("~") && !(t in canon)))];
  console.log(`Resolving ${linkTitles.length} player links through redirects...`);
  for (const part of chunk(linkTitles, 50)) {
    if (stopped) break;
    try {
      const d = await api({ action: "query", titles: part.join("|"), redirects: "1" });
      const back = new Map<string, string>(part.map((t) => [t, t]));
      for (const n of d.query?.normalized ?? []) back.set(n.to, back.get(n.from) ?? n.from);
      for (const t of part) canon[t] = t;
      for (const r of d.query?.redirects ?? []) canon[back.get(r.from) ?? r.from] = r.to;
      writeFileSync(redirectFile, JSON.stringify(canon));
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      console.log("Wikipedia keeps refusing; some links stay unresolved. Run again later to finish.");
      stopped = true;
    }
    await sleep(2000);
  }

  for (const { p, rows } of parsed) {
    for (const r of rows) {
      // Unlinked names are only unique within one country's list.
      const key = r.title.startsWith("~") ? `~${p.country}:${r.name}` : canon[r.title] ?? r.title;
      const e = players.get(key) ?? { name: r.name, countries: [], last: 0 };
      e.last = Math.max(e.last, r.last);
      if (!e.countries.includes(p.country)) e.countries.push(p.country);
      const f = e[p.format] ?? { matches: 0, runs: 0, wickets: 0 };
      f.matches += r.matches; f.runs += r.runs; f.wickets += r.wickets;
      e[p.format] = f;
      players.set(key, e);
    }
  }

  mkdirSync("data/wiki-lists", { recursive: true });
  writeFileSync("data/wiki-lists/players.json", JSON.stringify({
    fetched: new Date().toISOString().slice(0, 10),
    source: "English Wikipedia per-country lists of Test, ODI and Twenty20 International cricketers (CC BY-SA).",
    complete: !stopped,
    pages: pageReport,
    players: Object.fromEntries([...players].sort((a, b) => a[0].localeCompare(b[0]))),
  }));
  const empty = pageReport.filter((p) => p.rows === 0).map((p) => p.title);
  console.log(`Wrote data/wiki-lists/players.json: ${players.size} players from ${pageReport.length} pages${stopped ? " (INCOMPLETE, rerun to finish)" : ""}.`);
  if (empty.length) console.log(`Pages with no parsed rows (check layout): ${empty.join("; ")}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
