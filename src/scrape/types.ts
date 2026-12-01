import type { FormatTotals } from "../ingest/cricsheet";

/** One player's figures as read from a Cricinfo profile page. */
export interface ScrapedPlayer {
  cricinfoId: string;
  /** Cricsheet person identifier, when the player appears in Cricsheet. */
  cricsheetId: string | null;
  /** Full name from Cricinfo, e.g. "Virat Kohli". */
  name: string;
  /** Scorecard-style name from Cricsheet, e.g. "V Kohli", used as an alias. */
  cricsheetName: string | null;
  runs: FormatTotals;
  wickets: FormatTotals;
  matches: FormatTotals;
  /** ISO timestamp of when the page was fetched. */
  fetchedAt: string;
}

export interface ScrapeIssue {
  cricinfoId: string;
  problem: string;
}

export interface ScrapedFile {
  version: 1;
  generatedAt: string;
  source: "cricinfo";
  players: ScrapedPlayer[];
  /** Players that were not accepted, and why. */
  issues: ScrapeIssue[];
}
