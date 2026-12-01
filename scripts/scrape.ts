/**
 * Scrape career runs and wickets (Test, ODI, T20I) from ESPNcricinfo player
 * profile pages, for personal, local use. Run this on your own machine.
 *
 * Be polite: one request at a time with a delay. The script stops by itself if
 * the site starts refusing requests. You are responsible for complying with
 * the site's terms; do not redistribute the data or run a public service on it.
 *
 * Usage:
 *   npm run scrape -- --probe 253802          # fetch ONE page, save the HTML, show what was parsed
 *   npm run scrape -- --ids 253802,50710 --dry-run
 *   npm run scrape -- --limit 50              # most-capped 50 players first
 *   npm run scrape                            # everyone with >= 15 internationals + data/extra-players.csv
 *
 * Options:
 *   --min-matches N        players with at least N internationals in Cricsheet (default 15)
 *   --limit N              stop after N players
 *   --refresh-older-than D re-fetch cached pages older than D days (default: trust the cache)
 *   --extra FILE           extra players CSV (default data/extra-players.csv)
 *   --out FILE             output JSON (default data/scraped/stats.json)
 *   --skip-cricsheet       do not download Cricsheet (no candidate list, no cross-check)
 *   --ids-file F           scrape the Cricinfo ids in the first column of a CSV file
 *   --file Z --people P    use local Cricsheet zips / people.csv instead of downloading
 *   --dry-run              parse and report, but do not write the output file
 *
 * Environment (optional):
 *   CRICINFO_URL_TEMPLATE  default https://www.espncricinfo.com/ci/engine/player/{id}.html
 *   SCRAPE_USER_AGENT      override the User-Agent if the site rejects the default
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { aggregateZips, loadPeopleCsv, loadZips } from "../src/ingest/download";
import { parseExtraPlayers, parsePeopleCsv } from "../src/ingest/people";
import { describePage, parseCricinfoProfile } from "../src/scrape/cricinfo";
import { BlockedError, runQueue, type Cache, type FetchResult } from "../src/scrape/queue";
import type { ScrapeIssue, ScrapedFile, ScrapedPlayer } from "../src/scrape/types";
import { checkAgainstCricsheet, checkAnchors, type Figures } from "../src/scrape/validate";
import { sumTotals } from "../src/ingest/cricsheet";

const CACHE_DIR = "data/cache/cricinfo";
const PROBE_DIR = "data/probe";

interface Args {
  probe?: string;
  ids?: string[];
  minMatches: number;
  limit?: number;
  refreshDays?: number;
  extra: string;
  out: string;
  skipCricsheet: boolean;
  files: string[];
  people?: string;
  dryRun: boolean;
}

function parseArgs(argv: string[]): Args {
  const a: Args = { minMatches: 15, extra: "data/extra-players.csv", out: "data/scraped/stats.json", skipCricsheet: false, files: [], dryRun: false };
  const num = (v: string | undefined, name: string): number => {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${name} needs a non-negative number`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    if (k === "--probe") a.probe = argv[++i];
    else if (k === "--ids") a.ids = (argv[++i] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (k === "--ids-file") {
      // First column of a CSV (header row and non-numeric values are skipped).
      const ids = readFileSync(argv[++i] ?? "", "utf8").split(/\r?\n/).map((l) => l.split(",")[0]!.trim()).filter((v) => /^\d+$/.test(v));
      a.ids = [...new Set([...(a.ids ?? []), ...ids])];
    }
    else if (k === "--min-matches") a.minMatches = num(argv[++i], k);
    else if (k === "--limit") a.limit = num(argv[++i], k);
    else if (k === "--refresh-older-than") a.refreshDays = num(argv[++i], k);
    else if (k === "--extra") a.extra = argv[++i] ?? a.extra;
    else if (k === "--out") a.out = argv[++i] ?? a.out;
    else if (k === "--skip-cricsheet") a.skipCricsheet = true;
    else if (k === "--file") a.files.push(argv[++i] ?? "");
    else if (k === "--people") a.people = argv[++i];
    else if (k === "--dry-run") a.dryRun = true;
    else throw new Error(`Unknown argument: ${k}`);
  }
  if (a.probe && !/^\d+$/.test(a.probe)) throw new Error("--probe needs a numeric Cricinfo player id");
  for (const id of a.ids ?? []) if (!/^\d+$/.test(id)) throw new Error(`Invalid Cricinfo id: ${id}`);
  return a;
}

async function fetchPage(id: string): Promise<FetchResult> {
  const template = process.env.CRICINFO_URL_TEMPLATE ?? "https://www.espncricinfo.com/ci/engine/player/{id}.html";
  const res = await fetch(template.replace("{id}", id), {
    redirect: "follow",
    headers: {
      "User-Agent": process.env.SCRAPE_USER_AGENT ?? "Mozilla/5.0 (compatible; personal-cricket-stats-script/0.1)",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en",
    },
  });
  return { status: res.status, body: res.status === 200 ? await res.text() : "" };
}

const cachePath = (id: string) => join(CACHE_DIR, `${id}.html`);
const fileCache: Cache = {
  async get(id) {
    const f = cachePath(id);
    return existsSync(f) ? { fetchedAt: statSync(f).mtime, body: readFileSync(f, "utf8") } : null;
  },
  async set(id, body) {
    mkdirSync(CACHE_DIR, { recursive: true });
    writeFileSync(cachePath(id), body);
  },
};

async function probe(id: string) {
  console.log(`Fetching one page for player ${id} ...`);
  const res = await fetchPage(id);
  console.log(`HTTP ${res.status}, ${res.body.length} bytes`);
  if (res.status !== 200) {
    console.log("Could not fetch the page. If this is 403 or 429 the site is refusing automated requests.");
    process.exitCode = 1;
    return;
  }
  mkdirSync(PROBE_DIR, { recursive: true });
  const file = join(PROBE_DIR, `${id}.html`);
  writeFileSync(file, res.body);
  console.log(`Saved ${file}`);
  const parsed = parseCricinfoProfile(res.body);
  console.log("Parsed:", JSON.stringify(parsed, null, 2));
  if (!parsed || !parsed.battingFound || !parsed.bowlingFound) {
    console.log("\nParsing was incomplete. What the page contains:");
    console.log(JSON.stringify(describePage(res.body), null, 2));
    console.log("\nShare the output above (not the HTML file) so the parser can be adjusted.");
    process.exitCode = 1;
  }
}

interface Candidate {
  cricinfoId: string;
  name: string | null;
  cricsheetId: string | null;
  cricsheetName: string | null;
  matches: number;
  figures: Figures | null;
}

async function buildCandidates(args: Args): Promise<Candidate[]> {
  const byId = new Map<string, Candidate>();

  if (!args.skipCricsheet) {
    const people = parsePeopleCsv(await loadPeopleCsv(args.people));
    const agg = aggregateZips(await loadZips(args.files), ["male"]);
    console.log(`Cricsheet: ${agg.players.size} players, cutoff ${agg.cutoffDate}`);
    for (const p of agg.players.values()) {
      const cricinfoId = people.get(p.externalId)?.cricinfoId;
      if (!cricinfoId) continue;
      byId.set(cricinfoId, {
        cricinfoId, name: null, cricsheetId: p.externalId, cricsheetName: p.name,
        matches: sumTotals(p.matches), figures: { runs: p.runs, wickets: p.wickets },
      });
    }
  }

  if (args.ids) {
    return args.ids.map((id) => byId.get(id) ?? { cricinfoId: id, name: null, cricsheetId: null, cricsheetName: null, matches: 0, figures: null });
  }

  const list = [...byId.values()].filter((c) => c.matches >= args.minMatches);
  if (existsSync(args.extra)) {
    for (const e of parseExtraPlayers(readFileSync(args.extra, "utf8"))) {
      const known = byId.get(e.cricinfoId);
      if (known) {
        if (!list.includes(known)) list.push(known);
      } else {
        list.push({ cricinfoId: e.cricinfoId, name: e.name || null, cricsheetId: null, cricsheetName: null, matches: 0, figures: null });
      }
    }
  }
  // Most-capped first, so --limit gives the best-known players.
  list.sort((a, b) => b.matches - a.matches);
  return args.limit !== undefined ? list.slice(0, args.limit) : list;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.probe) return probe(args.probe);

  const candidates = await buildCandidates(args);
  if (candidates.length === 0) throw new Error("No players to scrape. Check --ids, --min-matches or data/extra-players.csv.");
  console.log(`Scraping ${candidates.length} players (about ${Math.ceil((candidates.length * 2.3) / 60)} minutes at normal pace).`);
  const byId = new Map(candidates.map((c) => [c.cricinfoId, c]));

  const accepted = new Map<string, ScrapedPlayer>();
  const issues = new Map<string, ScrapeIssue>();
  const reject = (id: string, problem: string) => {
    issues.set(id, { cricinfoId: id, problem });
    console.log(`  ! ${id}: ${problem}`);
  };

  const finish = () => {
    console.log(`\nAccepted ${accepted.size}, rejected ${issues.size}.`);
    if (args.dryRun) {
      for (const p of [...accepted.values()].slice(0, 10)) {
        console.log(`  ${p.name.padEnd(26)} runs ${String(sumTotals(p.runs)).padStart(6)}  wickets ${String(sumTotals(p.wickets)).padStart(4)}`);
      }
      return;
    }
    // Merge with any earlier output so partial or repeated runs accumulate.
    let existing: ScrapedFile | null = null;
    try {
      existing = JSON.parse(readFileSync(args.out, "utf8")) as ScrapedFile;
    } catch {
      /* first run */
    }
    const merged = new Map<string, ScrapedPlayer>((existing?.players ?? []).map((p) => [p.cricinfoId, p]));
    for (const [id, p] of accepted) merged.set(id, p);
    for (const id of issues.keys()) merged.delete(id);
    const touched = new Set([...accepted.keys(), ...issues.keys()]);
    const file: ScrapedFile = {
      version: 1,
      generatedAt: new Date().toISOString(),
      source: "cricinfo",
      players: [...merged.values()],
      issues: [...(existing?.issues ?? []).filter((i) => !touched.has(i.cricinfoId)), ...issues.values()],
    };
    mkdirSync(dirname(args.out), { recursive: true });
    writeFileSync(args.out, JSON.stringify(file, null, 1));
    console.log(`Wrote ${file.players.length} players to ${args.out}. Next: npm run load`);
  };

  try {
    await runQueue({
      ids: candidates.map((c) => c.cricinfoId),
      fetcher: fetchPage,
      cache: fileCache,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      random: Math.random,
      now: () => new Date(),
      maxAgeMs: args.refreshDays === undefined ? undefined : args.refreshDays * 86_400_000,
      onResult: (r, i, total) => {
        const c = byId.get(r.id)!;
        const label = c.name ?? c.cricsheetName ?? "";
        console.log(`[${i + 1}/${total}] ${r.id} ${label} ${r.outcome}${r.note ? ` (${r.note})` : ""}`);
        if (r.outcome === "notfound") return reject(r.id, "page not found (404)");
        if (r.outcome === "failed" || r.body === null) return reject(r.id, r.note ?? "fetch failed");

        const parsed = parseCricinfoProfile(r.body);
        if (!parsed) return reject(r.id, "no career tables found on the page");
        if (!parsed.battingFound || !parsed.bowlingFound) {
          return reject(r.id, `incomplete profile (batting found: ${parsed.battingFound}, bowling found: ${parsed.bowlingFound})`);
        }
        if (c.figures) {
          const bad = checkAgainstCricsheet(parsed, c.figures);
          if (bad.length) return reject(r.id, bad.join("; "));
        }
        // Anchor players have published, unchanging totals. A mismatch means the
        // parser or the page layout is wrong, so the figures must not be used.
        const anchorProblems = checkAnchors(new Map([[r.id, parsed]]));
        if (anchorProblems.length) return reject(r.id, `anchor mismatch: ${anchorProblems.join("; ")}`);
        accepted.set(r.id, {
          cricinfoId: r.id,
          cricsheetId: c.cricsheetId,
          name: parsed.name ?? c.name ?? c.cricsheetName ?? r.id,
          cricsheetName: c.cricsheetName,
          runs: parsed.runs,
          wickets: parsed.wickets,
          matches: parsed.matches,
          fetchedAt: statSync(cachePath(r.id)).mtime.toISOString(),
        });
        issues.delete(r.id);
      },
    });
  } catch (e) {
    if (e instanceof BlockedError) {
      console.error(`\n${e.message}`);
      process.exitCode = 1;
    } else throw e;
  } finally {
    finish();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
