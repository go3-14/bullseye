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
}

export interface PlayerDb {
  cutoff: string;
  listsFetched: string;
  rows: Cricketer[];
}

type Row = [string, Parts | null, Parts | null, string, string?, string?, string?];

export function parsePlayers(d: { cutoff?: string; listsFetched?: string; players: Row[] }): PlayerDb {
  return {
    cutoff: d.cutoff ?? "",
    listsFetched: d.listsFetched ?? "",
    rows: d.players.map(([name, r, w, src, alias, asof, legal]) => ({
      name,
      lower: name.toLowerCase(),
      alias: alias || null,
      aliasLower: alias ? alias.toLowerCase() : "",
      legal: legal || null,
      legalLower: legal ? legal.toLowerCase() : "",
      runs: r,
      wickets: w,
      src: { runs: src[0] ?? "-", wickets: src[1] ?? "-" },
      asof: asof || null,
    })),
  };
}

/** Search by common name, scorecard name or full legal name; only players with that statistic. */
export function search(db: PlayerDb, query: string, stat: CricketStat, limit = 12): Cricketer[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  const out: Cricketer[] = [];
  for (const x of db.rows) {
    if (!x[stat]) continue;
    if (x.lower.includes(q) || x.aliasLower.includes(q) || x.legalLower.includes(q)) {
      out.push(x);
      if (out.length >= limit) break;
    }
  }
  return out;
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
