import type { CricketStat, Parts } from "./types";

export interface Cricketer {
  name: string;
  lower: string;
  alias: string | null;
  aliasLower: string;
  legal: string | null;
  legalLower: string;
  runs: Parts | null;
  wickets: Parts | null;
  src: Record<CricketStat, string>;
  asof: string | null;
  /** Countries played for, e.g. "India", and the last year of an international, where known. */
  team: string | null;
  last: number | null;
}

export interface PlayerDb {
  cutoff: string;
  listsFetched: string;
  rows: Cricketer[];
}

type Row = [string, Parts | null, Parts | null, string, string?, string?, string?, number?, number?];

const ZERO: Parts = [0, 0, 0];

export function parsePlayers(d: { cutoff?: string; listsFetched?: string; teams?: string[]; players: Row[] }): PlayerDb {
  return {
    cutoff: d.cutoff ?? "",
    listsFetched: d.listsFetched ?? "",
    rows: d.players.map(([name, r, w, src, alias, asof, legal, team, last]) => ({
      name,
      lower: name.toLowerCase(),
      alias: alias || null,
      aliasLower: alias ? alias.toLowerCase() : "",
      legal: legal || null,
      legalLower: legal ? legal.toLowerCase() : "",
      // A player with no runs or no wickets has none: zero, so batters can be picked in wickets rounds too.
      runs: r ?? (w ? ZERO : null),
      wickets: w ?? (r ? ZERO : null),
      src: { runs: src[0] ?? "-", wickets: src[1] ?? "-" },
      asof: asof || null,
      team: (team && d.teams?.[team]) || null,
      last: last || null,
    })),
  };
}

/**
 * Search by common name, scorecard name or full legal name. Exact names first, then names with a
 * word starting with the query, then the rest; the file lists bigger careers first within each.
 */
export function search(db: PlayerDb, query: string, stat: CricketStat, limit = 12): Cricketer[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const words = (s: string) => s.split(/[\s.'-]+/);
  const ranks: Cricketer[][] = [[], [], []];
  for (const x of db.rows) {
    if (!x[stat]) continue;
    if (!(x.lower.includes(q) || x.aliasLower.includes(q) || x.legalLower.includes(q))) continue;
    const rank = x.lower === q ? 0 : x.lower.startsWith(q) || words(x.lower).some((w) => w.startsWith(q)) ? 1 : 2;
    ranks[rank]!.push(x);
  }
  return ranks.flat().slice(0, limit);
}

/** "India, last played 2024": where and when, to tell namesakes apart. */
export function teamLine(x: Pick<Cricketer, "team" | "last">): string | null {
  if (!x.team) return null;
  return x.last ? `${x.team}, last played ${x.last}` : x.team;
}

export function sourceLabel(src: string | undefined, asof: string | null | undefined, db: PlayerDb | null): string {
  switch (src) {
    case "c": return "Cricinfo" + (asof ? ", " + asof : "");
    case "v": return "checked" + (asof ? " " + asof : "");
    case "w": return "Wikipedia" + (db?.listsFetched ? ", " + db.listsFetched : "");
    case "a": return "≈ Cricsheet";
    case "md": return "MDBList" + (asof ? ", updated " + asof : "");
    case "m": return "from memory";
    default: return "";
  }
}
