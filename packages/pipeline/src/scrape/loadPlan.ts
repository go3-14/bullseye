import type { PlayerTotals } from "../ingest/cricsheet";
import type { ScrapedFile, ScrapedPlayer } from "./types";

export interface PlayerRow {
  cricinfo_id: string;
  external_id?: string;
  canonical_name: string;
  aliases: string[];
  /** Lowercased full name plus aliases, searched by the app. */
  search_text: string;
}

export function toPlayerRow(p: ScrapedPlayer): PlayerRow {
  const aliases = p.cricsheetName && p.cricsheetName !== p.name ? [p.cricsheetName] : [];
  return {
    cricinfo_id: p.cricinfoId,
    ...(p.cricsheetId ? { external_id: p.cricsheetId } : {}),
    canonical_name: p.name,
    aliases,
    search_text: [p.name, ...aliases].join(" ").toLowerCase(),
  };
}

/**
 * Players already known from Cricsheet are upserted on `external_id` so they
 * merge with rows created by `npm run ingest`; the rest are keyed by
 * `cricinfo_id`.
 */
export function planPlayerRows(players: ScrapedPlayer[]): { withCricsheet: PlayerRow[]; withoutCricsheet: PlayerRow[] } {
  const rows = players.map(toPlayerRow);
  return {
    withCricsheet: rows.filter((r) => r.external_id),
    withoutCricsheet: rows.filter((r) => !r.external_id),
  };
}

/** Adapt a scraped player to the shape planSnapshots expects, keyed by Cricinfo id. */
export function toPlayerTotals(p: ScrapedPlayer): PlayerTotals {
  return { externalId: p.cricinfoId, name: p.name, runs: p.runs, wickets: p.wickets, matches: p.matches };
}

/** The date the figures were current: when the page was fetched (YYYY-MM-DD). */
export const cutoffDateOf = (p: ScrapedPlayer): string => p.fetchedAt.slice(0, 10);

const isTotals = (v: unknown): boolean =>
  typeof v === "object" && v !== null &&
  ["test", "odi", "t20i"].every((k) => Number.isInteger((v as Record<string, unknown>)[k]) && (v as Record<string, number>)[k]! >= 0);

/** Validate the scraped JSON file before anything is written to the database. */
export function parseScrapedFile(raw: string): ScrapedFile {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error("Scraped file is not valid JSON");
  }
  const f = json as Partial<ScrapedFile>;
  if (f?.version !== 1 || f.source !== "cricinfo" || !Array.isArray(f.players)) {
    throw new Error("Scraped file has an unexpected format (expected version 1, source cricinfo)");
  }
  for (const p of f.players) {
    if (
      !p || typeof p.cricinfoId !== "string" || !/^\d+$/.test(p.cricinfoId) ||
      typeof p.name !== "string" || p.name.trim() === "" ||
      !isTotals(p.runs) || !isTotals(p.wickets) ||
      typeof p.fetchedAt !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(p.fetchedAt)
    ) {
      throw new Error(`Scraped file has an invalid player entry: ${JSON.stringify(p)?.slice(0, 120)}`);
    }
  }
  return f as ScrapedFile;
}
