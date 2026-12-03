import type { Game, GameKind, Stat } from "./types";

/** "12,000" -> 12000; anything that isn't a whole number -> null. */
export const toInt = (s: unknown): number | null => {
  const t = String(s ?? "").replace(/[,\s]/g, "");
  return /^\d+$/.test(t) && t.length < 9 ? Number(t) : null;
};

export const fmt = (n: number) => Number(n).toLocaleString("en-GB");

export interface Metric {
  label: string;
  /** What a player types, e.g. "4.3" -> 430. Scores are stored as whole numbers so sums and ties are exact. */
  parse: (s: unknown) => number | null;
  format: (n: number) => string;
  /** Highest value one pick can have; undefined when there is no limit. */
  max?: number;
  inputMode: "numeric" | "decimal";
  example: string;
  /** A random target per pick, as `min + rand * spread`, rounded to `step` once multiplied up. */
  random: { min: number; spread: number; step: number };
}

const counting = (label: string, example: string, random: Metric["random"]): Metric =>
  ({ label, parse: toInt, format: fmt, inputMode: "numeric", example, random });

/** A rating with a fixed number of decimals, stored multiplied by 10^decimals. A comma works as the decimal point. */
function rating(label: string, decimals: number, outOf: number, example: string, from: number, to: number): Metric {
  const scale = 10 ** decimals;
  const pattern = new RegExp(`^\\d{1,3}(\\.\\d{1,${decimals}})?$`);
  return {
    label,
    parse: (s) => {
      const t = String(s ?? "").trim().replace(",", ".");
      return pattern.test(t) ? Math.round(Number(t) * scale) : null;
    },
    format: (n) => (n / scale).toFixed(decimals),
    max: outOf * scale,
    inputMode: "decimal",
    example,
    random: { min: from * scale, spread: (to - from) * scale, step: scale / 10 },
  };
}

export const METRICS: Record<Stat, Metric> = {
  runs: counting("Runs", "20000", { min: 3000, spread: 7000, step: 100 }),
  wickets: counting("Wickets", "800", { min: 100, spread: 350, step: 10 }),
  letterboxd: rating("Letterboxd", 2, 5, "11.5", 2.8, 4.3),
  imdb: rating("IMDb", 1, 10, "22.5", 5.5, 8.5),
};

export interface Kind {
  label: string;
  one: string;
  many: string;
  /** The first is the default. */
  stats: Stat[];
}

export const KINDS: Record<GameKind, Kind> = {
  movies: { label: "Movies", one: "movie", many: "movies", stats: ["letterboxd", "imdb"] },
  cricket: { label: "Cricket", one: "cricketer", many: "cricketers", stats: ["runs", "wickets"] },
};

/** Games saved before movies existed have no kind: they are cricket games. */
export const kindOf = (g: Pick<Game, "kind">): GameKind => g.kind ?? "cricket";

export function randomTarget(stat: Stat, n: number, rand = Math.random): number {
  const { min, spread, step } = METRICS[stat].random;
  return Math.round(((min + rand() * spread) * n) / step) * step;
}

/** A target typed for `n` picks: more than zero, and reachable when picks have a maximum. */
export function parseTarget(stat: Stat, s: unknown, n: number): number | null {
  const m = METRICS[stat];
  const t = m.parse(s);
  return t && (m.max == null || t <= m.max * n) ? t : null;
}

/** One pick's value typed by hand, within the statistic's range. */
export function parseScore(stat: Stat, s: unknown): number | null {
  const m = METRICS[stat];
  const v = m.parse(s);
  return v != null && (m.max == null || v <= m.max) ? v : null;
}
