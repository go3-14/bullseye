import type { CricketStat } from "./types";
import { parsePlayers, type Cricketer, type PlayerDb } from "@cricket/shared";

export { parsePlayers };
export type { Cricketer, PlayerDb };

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
