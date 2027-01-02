import type { CricketStat } from "./protocol";

export type Parts = [number, number, number];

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
