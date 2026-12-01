/**
 * Fetch players' common names and full legal names for the phone game.
 *
 *   npm run fetch:names
 *
 * - Wikidata (CC0): items with an ESPNcricinfo player ID (P2697) give the
 *   common name (English or multilingual label), any "birth name" (P1477)
 *   and the English Wikipedia article.
 * - English Wikipedia: the cricketer infobox's `fullname` / `birth_name`.
 *
 * Requests identify the project with its public repository as the contact,
 * as Wikimedia asks of automated clients, and go out slowly in batches.
 * Output: data/player-names.json, keyed by Cricinfo id.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { aggregateZips, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { parsePeopleCsv } from "../src/ingest/people";
import { sumTotals } from "../src/ingest/cricsheet";
import { chunk } from "../src/ingest/plan";
import { LEGEND_CRICINFO_IDS } from "../src/play/legendIds";
import { cleanLabel, legalNameFromWikitext } from "../src/play/names";

const UA = "cricket-game-personal/0.1 (https://github.com/go3-14/cricket-game)";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

class Refused extends Error {}

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { ...init, headers: { "User-Agent": UA, Accept: "application/json", ...(init.headers ?? {}) } });
    if (res.status === 429 || res.status >= 500) {
      const retryAfter = Number(res.headers.get("retry-after"));
      const wait = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 20000 * (attempt + 1);
      console.log(`  HTTP ${res.status}, waiting ${wait / 1000}s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url.slice(0, 120)}`);
    return res.json();
  }
  throw new Refused(`Gave up after repeated refusals: ${url.slice(0, 120)}`);
}

const CACHE = "data/cache/names";
const readCache = <T>(f: string): T | null => (existsSync(`${CACHE}/${f}`) ? (JSON.parse(readFileSync(`${CACHE}/${f}`, "utf8")) as T) : null);
const writeCache = (f: string, v: unknown) => { mkdirSync(CACHE, { recursive: true }); writeFileSync(`${CACHE}/${f}`, JSON.stringify(v)); };

interface NameEntry {
  item: string;
  /** Common name: the English Wikipedia article title (cleaned), else the Wikidata label. */
  label: string | null;
  legal: string | null;
  legalSource: "wikipedia" | "wikidata" | null;
  wiki: string | null;
}

async function main() {
  // 1. The Cricinfo ids we need: every men's international player with stats, plus listed legends.
  const people = parsePeopleCsv(await loadPeopleCsv());
  const agg = aggregateZips(await loadZips([]), ["male"]);
  const ids = new Set<string>(Object.values(LEGEND_CRICINFO_IDS));
  for (const p of agg.players.values()) {
    if (sumTotals(p.runs) + sumTotals(p.wickets) === 0) continue;
    const id = people.get(p.externalId)?.cricinfoId;
    if (id) ids.add(id);
  }
  console.log(`Looking up ${ids.size} Cricinfo ids on Wikidata...`);

  // 2. Wikidata, 400 ids per SPARQL query (cached, so a rerun skips this step).
  const out = new Map<string, NameEntry>(Object.entries(readCache<Record<string, NameEntry>>("wikidata.json") ?? {}));
  const todo = out.size ? [] : [...ids];
  for (const part of chunk(todo, 400)) {
    const values = part.map((i) => `"${i}"`).join(" ");
    const query = `SELECT ?id ?item ?en ?mul ?birth ?title WHERE {
      VALUES ?id { ${values} } ?item wdt:P2697 ?id .
      OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
      OPTIONAL { ?item rdfs:label ?mul FILTER(LANG(?mul) = "mul") }
      OPTIONAL { ?item wdt:P1477 ?birth FILTER(LANG(?birth) IN ("en", "mul", "")) }
      OPTIONAL { ?a schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?title }
    }`;
    const d = (await getJson("https://query.wikidata.org/sparql", {
      method: "POST",
      body: new URLSearchParams({ query }),
      headers: { Accept: "application/sparql-results+json" },
    })) as { results: { bindings: Record<string, { value: string }>[] } };
    for (const b of d.results.bindings) {
      const id = b.id!.value;
      if (out.has(id)) continue; // first item wins when an id is on two items
      out.set(id, {
        item: b.item!.value.split("/").pop()!,
        label: cleanLabel(b.title?.value ?? b.en?.value ?? b.mul?.value ?? null),
        legal: b.birth?.value ?? null,
        legalSource: b.birth ? "wikidata" : null,
        wiki: b.title?.value ?? null,
      });
    }
    process.stdout.write(`  ${out.size} found\r`);
    await sleep(1000);
  }
  if (todo.length) writeCache("wikidata.json", Object.fromEntries(out));
  console.log(`\nWikidata: ${out.size} of ${ids.size} ids have an item.`);

  // 3. Wikipedia infobox full names, 50 articles per request.
  const byTitle = new Map<string, string[]>();
  for (const [id, e] of out) if (e.wiki) byTitle.set(e.wiki, [...(byTitle.get(e.wiki) ?? []), id]);
  // Progress is cached per article title, so a rerun continues where it stopped.
  const wikiDone: Record<string, string | null> = readCache("wikipedia.json") ?? {};
  // Also players who are only in Wikipedia's per-country lists (no Cricsheet / Wikidata link).
  const listTitles = existsSync("data/wiki-lists/players.json")
    ? Object.keys((JSON.parse(readFileSync("data/wiki-lists/players.json", "utf8")) as { players: Record<string, unknown> }).players)
    : [];
  const listOnly = listTitles.filter((t) => !t.startsWith("~") && !byTitle.has(t));
  const titles = [...new Set([...byTitle.keys(), ...listOnly])].filter((t) => !(t in wikiDone));
  let stopped = false, done = 0;
  for (const part of chunk(titles, 50)) {
    const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
      action: "query", prop: "revisions", rvprop: "content", rvslots: "main", rvsection: "0", redirects: "1",
      format: "json", formatversion: "2", maxlag: "5", titles: part.join("|"),
    });
    let d;
    try {
      d = (await getJson(url)) as {
      query?: {
        pages?: { title: string; revisions?: { slots: { main: { content: string } } }[] }[];
        redirects?: { from: string; to: string }[];
        normalized?: { from: string; to: string }[];
      };
    };
    } catch (e) {
      if (!(e instanceof Refused)) throw e;
      console.log(`\nWikipedia keeps refusing; stopping here. Run again later to continue (progress is saved).`);
      stopped = true;
      break;
    }
    const back = new Map<string, string>(); // final title -> requested title
    for (const t of part) back.set(t, t);
    for (const n of d.query?.normalized ?? []) back.set(n.to, back.get(n.from) ?? n.from);
    for (const r of d.query?.redirects ?? []) back.set(r.to, back.get(r.from) ?? r.from);
    for (const t of part) wikiDone[t] = null;
    for (const page of d.query?.pages ?? []) {
      const text = page.revisions?.[0]?.slots.main.content;
      wikiDone[back.get(page.title) ?? page.title] = text ? legalNameFromWikitext(text) : null;
    }
    writeCache("wikipedia.json", wikiDone);
    done += part.length;
    process.stdout.write(`  Wikipedia: ${done}/${titles.length} articles this run\r`);
    await sleep(3000);
  }
  console.log("");
  let fromWiki = 0;
  for (const [title, legal] of Object.entries(wikiDone)) {
    if (!legal) continue;
    for (const id of byTitle.get(title) ?? []) {
      const e = out.get(id)!;
      e.legal = legal;
      e.legalSource = "wikipedia";
      fromWiki++;
    }
  }
  const remaining = [...byTitle.keys(), ...listOnly].filter((t) => !(t in wikiDone)).length;
  console.log(`Wikipedia: ${fromWiki} full names so far; ${remaining} articles still to read${stopped ? " (stopped early)" : ""}.`);

  const players = Object.fromEntries([...out].sort((a, b) => Number(a[0]) - Number(b[0])));
  const withLegal = [...out.values()].filter((e) => e.legal).length;
  writeFileSync("data/player-names.json", JSON.stringify({
    fetched: new Date().toISOString().slice(0, 10),
    sources: "Common names and birth names: Wikidata (CC0). Full names: English Wikipedia cricketer infoboxes (CC BY-SA).",
    players,
    // Legal names for list-only players, keyed by Wikipedia article title (null = none found).
    titles: Object.fromEntries(listOnly.filter((t) => t in wikiDone).sort().map((t) => [t, wikiDone[t] ?? null])),
  }, null, 0) + "\n");
  console.log(`Wrote data/player-names.json: ${out.size} players, ${withLegal} with a full legal name.`);

  // Confirm the hand-listed legend ids point at the right people.
  for (const [name, id] of Object.entries(LEGEND_CRICINFO_IDS)) {
    const e = out.get(id);
    console.log(`  legend check: ${name} -> ${id} -> ${e?.label ?? "NOT FOUND"}${e?.legal ? ` (${e.legal})` : ""}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
