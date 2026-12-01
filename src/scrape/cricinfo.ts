import * as cheerio from "cheerio";
import type { Format, FormatTotals } from "../ingest/cricsheet";

/**
 * Parse career figures from an ESPNcricinfo player profile page.
 *
 * IMPORTANT: the real page layout has not been verified from the development
 * environment (the site is blocked there). Two strategies are implemented and
 * the first one that finds both batting and bowling data wins:
 *
 *   1. HTML career tables (a batting table with Runs/HS columns and a bowling
 *      table with a Wkts column; one row per format).
 *   2. JSON embedded in <script id="__NEXT_DATA__">, searching for row-like
 *      objects labelled Tests / ODIs / T20Is.
 *
 * Use `npm run scrape -- --probe <id>` against a real page and adjust if needed.
 * Only international formats are read; FC, List A, IPL and other rows are ignored.
 */

export interface ProfileStats {
  name: string | null;
  runs: FormatTotals;
  wickets: FormatTotals;
  matches: FormatTotals;
  battingFound: boolean;
  bowlingFound: boolean;
  strategy: "html-table" | "next-data";
}

const emptyTotals = (): FormatTotals => ({ test: 0, odi: 0, t20i: 0 });

const FORMAT_LABELS: [RegExp, Format][] = [
  [/^tests?$/i, "test"],
  [/^odis?$/i, "odi"],
  [/^t20is?$/i, "t20i"],
];

export function formatFromLabel(label: string): Format | null {
  const t = label.trim();
  for (const [re, f] of FORMAT_LABELS) if (re.test(t)) return f;
  return null;
}

/**
 * Parse a count such as "12,400", 12400 or "-". Dashes and blanks mean zero.
 * Returns null for anything else (so a broken table is rejected, not read as 0).
 */
export function parseCount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) && value >= 0 ? Math.trunc(value) : null;
  if (typeof value !== "string") return null;
  const t = value.replace(/[,\s]/g, "");
  if (t === "" || t === "-" || t === "--") return 0;
  return /^\d+$/.test(t) ? Number(t) : null;
}

interface Collected {
  runs: FormatTotals;
  wickets: FormatTotals;
  matches: FormatTotals;
  battingRows: number;
  bowlingRows: number;
}

const newCollected = (): Collected => ({
  runs: emptyTotals(), wickets: emptyTotals(), matches: emptyTotals(), battingRows: 0, bowlingRows: 0,
});

function parseTables($: cheerio.CheerioAPI): Collected {
  const out = newCollected();
  let battingDone = false;
  let bowlingDone = false;

  $("table").each((_, table) => {
    if (battingDone && bowlingDone) return;
    const rows = $(table).find("tr").toArray();
    if (rows.length < 2) return;
    const headers = $(rows[0]).children("th,td").toArray().map((c) => $(c).text().trim().toLowerCase());
    const col = (...names: string[]) => headers.findIndex((h) => names.includes(h));
    const mat = col("mat", "matches");
    const runs = col("runs");
    const wkts = col("wkts", "wickets");
    const isBowling = wkts >= 0 && mat >= 0;
    const isBatting = !isBowling && runs >= 0 && mat >= 0 && col("hs") >= 0;
    if ((isBowling && bowlingDone) || (isBatting && battingDone) || (!isBowling && !isBatting)) return;

    const stat = new Map<Format, { mat: number; value: number }>();
    for (const tr of rows.slice(1)) {
      const cells = $(tr).children("th,td").toArray().map((c) => $(c).text().trim());
      const format = formatFromLabel(cells[0] ?? "");
      if (!format) continue;
      const m = parseCount(cells[mat]);
      const v = parseCount(cells[isBowling ? wkts : runs]);
      if (m === null || v === null) return; // malformed table: reject it entirely
      stat.set(format, { mat: m, value: v });
    }
    if (stat.size === 0) return;

    for (const [format, { mat: m, value }] of stat) {
      out.matches[format] = Math.max(out.matches[format], m);
      if (isBowling) out.wickets[format] = value;
      else out.runs[format] = value;
    }
    if (isBowling) {
      bowlingDone = true;
      out.bowlingRows = stat.size;
    } else {
      battingDone = true;
      out.battingRows = stat.size;
    }
  });
  return out;
}

const LABEL_KEYS = ["format", "class", "type", "matchType", "label", "name", "title"];

function parseNextData($: cheerio.CheerioAPI): Collected {
  const out = newCollected();
  const raw = $("script#__NEXT_DATA__").first().text();
  if (!raw) return out;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return out;
  }
  const seenBat = new Set<Format>();
  const seenBowl = new Set<Format>();

  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (node === null || typeof node !== "object") return;
    const obj = node as Record<string, unknown>;
    let format: Format | null = null;
    for (const k of LABEL_KEYS) {
      const v = obj[k];
      if (typeof v === "string" && (format = formatFromLabel(v))) break;
    }
    if (format) {
      const pick = (...keys: string[]) => keys.map((k) => obj[k]).find((v) => v !== undefined);
      const mat = parseCount(pick("mat", "matches"));
      const runs = pick("runs");
      const wkts = pick("wkts", "wickets");
      if (wkts !== undefined && mat !== null && !seenBowl.has(format)) {
        const w = parseCount(wkts);
        if (w !== null) {
          out.wickets[format] = w;
          out.matches[format] = Math.max(out.matches[format], mat);
          seenBowl.add(format);
          out.bowlingRows++;
        }
      } else if (runs !== undefined && wkts === undefined && mat !== null && !seenBat.has(format)) {
        const r = parseCount(runs);
        if (r !== null) {
          out.runs[format] = r;
          out.matches[format] = Math.max(out.matches[format], mat);
          seenBat.add(format);
          out.battingRows++;
        }
      }
    }
    Object.values(obj).forEach(walk);
  };
  walk(data);
  return out;
}

function parseName($: cheerio.CheerioAPI): string | null {
  const h1 = $("h1").first().text().trim();
  if (h1) return h1;
  const og = $('meta[property="og:title"]').attr("content")?.trim();
  if (og) return og.replace(/\s*[-|:].*$/, "").replace(/\s+Profile$/i, "").trim() || null;
  return null;
}

/**
 * Returns null when no usable career table is found at all. Callers must also
 * check `battingFound` and `bowlingFound`: a missing table must never be read
 * as "zero", so incomplete profiles are rejected upstream.
 */
export function parseCricinfoProfile(html: string): ProfileStats | null {
  const $ = cheerio.load(html);
  const name = parseName($);

  const attempts = [
    { strategy: "html-table" as const, c: parseTables($) },
    { strategy: "next-data" as const, c: parseNextData($) },
  ];
  const toStats = ({ strategy, c }: (typeof attempts)[number]): ProfileStats => ({
    name,
    runs: c.runs,
    wickets: c.wickets,
    matches: c.matches,
    battingFound: c.battingRows > 0,
    bowlingFound: c.bowlingRows > 0,
    strategy,
  });

  const complete = attempts.find((a) => a.c.battingRows > 0 && a.c.bowlingRows > 0);
  if (complete) return toStats(complete);

  // Partial results are still returned so the probe can show what was seen.
  const best = attempts
    .filter((a) => a.c.battingRows + a.c.bowlingRows > 0)
    .sort((a, b) => b.c.battingRows + b.c.bowlingRows - (a.c.battingRows + a.c.bowlingRows))[0];
  return best ? toStats(best) : null;
}

/**
 * Describe what is on a page, for `--probe` when parsing fails or looks wrong:
 * the table headers and first-column labels, and whether embedded JSON exists.
 */
export function describePage(html: string): {
  title: string;
  h1: string;
  hasNextData: boolean;
  tables: { headers: string[]; firstColumn: string[] }[];
} {
  const $ = cheerio.load(html);
  return {
    title: $("title").first().text().trim(),
    h1: $("h1").first().text().trim(),
    hasNextData: $("script#__NEXT_DATA__").length > 0,
    tables: $("table").toArray().map((t) => {
      const rows = $(t).find("tr").toArray();
      const cells = (r: (typeof rows)[number]) => $(r).children("th,td").toArray().map((c) => $(c).text().trim());
      return {
        headers: rows[0] ? cells(rows[0]) : [],
        firstColumn: rows.slice(1, 8).map((r) => cells(r)[0] ?? ""),
      };
    }),
  };
}
