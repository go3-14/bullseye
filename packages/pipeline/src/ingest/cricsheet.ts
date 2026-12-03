/**
 * Pure parsing and aggregation of Cricsheet match JSON into career totals.
 * No network or database access here so it can be unit tested.
 *
 * Cricsheet format reference: https://cricsheet.org/format/json/
 */

export type Format = "test" | "odi" | "t20i";

export interface FormatTotals {
  test: number;
  odi: number;
  t20i: number;
}

export interface PlayerTotals {
  /** Cricsheet person identifier (stable across matches). */
  externalId: string;
  /** Name as printed on Cricsheet scorecards, e.g. "V Kohli". */
  name: string;
  runs: FormatTotals;
  wickets: FormatTotals;
  /** Matches in which the player was in the playing XI (per Cricsheet). */
  matches: FormatTotals;
}

export interface AggregateResult {
  players: Map<string, PlayerTotals>;
  matchesCounted: number;
  matchesSkipped: number;
  /** Latest match date seen, YYYY-MM-DD, or null if no matches counted. */
  cutoffDate: string | null;
}

interface Delivery {
  batter?: string;
  bowler?: string;
  runs?: { batter?: number };
  wickets?: { kind?: string; player_out?: string }[];
}

export interface CricsheetMatch {
  info?: {
    gender?: string;
    match_type?: string;
    team_type?: string;
    dates?: string[];
    /** Team name -> players who took the field. Excludes umpires and referees. */
    players?: Record<string, string[]>;
    registry?: { people?: Record<string, string> };
  };
  innings?: {
    super_over?: boolean;
    overs?: { deliveries?: Delivery[] }[];
  }[];
}

/** Dismissals credited to the bowler. Run outs, retirements etc. are not. */
export const BOWLER_WICKET_KINDS: ReadonlySet<string> = new Set([
  "bowled",
  "caught",
  "caught and bowled",
  "lbw",
  "stumped",
  "hit wicket",
]);

export interface AggregateOptions {
  /** Which genders to count. Default: men only. */
  genders?: string[];
}

export function formatOf(info: NonNullable<CricsheetMatch["info"]>): Format | null {
  if (info.team_type !== "international") return null;
  switch (info.match_type) {
    case "Test":
      return "test";
    case "ODI":
      return "odi";
    case "T20":
      return "t20i";
    default:
      return null;
  }
}

const emptyTotals = (): FormatTotals => ({ test: 0, odi: 0, t20i: 0 });

export const sumTotals = (t: FormatTotals): number => t.test + t.odi + t.t20i;

/** Add one match into the running aggregate. Returns true if it was counted. */
export function addMatch(
  agg: AggregateResult,
  match: CricsheetMatch,
  options: AggregateOptions = {},
): boolean {
  const genders = options.genders ?? ["male"];
  const info = match.info;
  const format = info ? formatOf(info) : null;
  const people = info?.registry?.people;
  if (!info || !format || !people || !info.gender || !genders.includes(info.gender)) {
    agg.matchesSkipped++;
    return false;
  }

  const ensure = (name: string): PlayerTotals | null => {
    const id = people[name];
    if (!id) return null;
    let p = agg.players.get(id);
    if (!p) {
      p = { externalId: id, name, runs: emptyTotals(), wickets: emptyTotals(), matches: emptyTotals() };
      agg.players.set(id, p);
    }
    return p;
  };

  // Register everyone who took the field, even with no runs or wickets. The
  // registry also lists umpires and referees, so it is not used for this.
  const squad = new Set(Object.values(info.players ?? {}).flat());
  for (const name of squad) {
    const p = ensure(name);
    if (p) p.matches[format] += 1;
  }

  for (const innings of match.innings ?? []) {
    // Super overs are not part of official career figures.
    if (innings.super_over) continue;
    for (const over of innings.overs ?? []) {
      for (const d of over.deliveries ?? []) {
        if (d.batter && d.runs?.batter) {
          const p = ensure(d.batter);
          if (p) p.runs[format] += d.runs.batter;
        }
        if (d.bowler && d.wickets) {
          for (const w of d.wickets) {
            if (w.kind && BOWLER_WICKET_KINDS.has(w.kind)) {
              const p = ensure(d.bowler);
              if (p) p.wickets[format] += 1;
            }
          }
        }
      }
    }
  }

  const dates = info.dates ?? [];
  const last = dates.length ? [...dates].sort().at(-1)! : null;
  if (last && (!agg.cutoffDate || last > agg.cutoffDate)) agg.cutoffDate = last;
  agg.matchesCounted++;
  return true;
}

export function newAggregate(): AggregateResult {
  return { players: new Map(), matchesCounted: 0, matchesSkipped: 0, cutoffDate: null };
}

export function aggregateMatches(
  matches: Iterable<CricsheetMatch>,
  options: AggregateOptions = {},
): AggregateResult {
  const agg = newAggregate();
  for (const m of matches) addMatch(agg, m, options);
  return agg;
}
