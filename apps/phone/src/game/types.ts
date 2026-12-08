export type GameKind = "cricket" | "movies";
export type CricketStat = "runs" | "wickets";
export type MovieStat = "letterboxd" | "imdb";
export type Stat = CricketStat | MovieStat;
export type Parts = [number, number, number];

export interface Pick {
  name: string;
  /** The film's id at the ratings service; cricketers and hand-typed picks have none. */
  ref?: string;
  /** The film's page on Letterboxd, known once its rating has been looked up. */
  link?: string;
  /** The film's poster (TMDB image URL), when it was previewed before picking. */
  poster?: string;
  /** A line telling the film apart, e.g. "1995 · 2h 50m · Crime, Drama". */
  info?: string;
  total: number | null;
  parts?: Parts;
  src?: string;
  asof?: string | null;
  legal?: string | null;
  manual?: boolean;
  /** A corrected total typed after the reveal. */
  fix?: number;
}

export interface Round {
  no: number;
  stat: Stat;
  target: number;
  order: string[];
  picks: Record<string, Pick[]>;
  status: "picking" | "totals" | "done";
}

export interface Player {
  id: string;
  name: string;
}

export interface Game {
  id: string;
  /** Missing on games saved before movies existed: cricket. */
  kind?: GameKind;
  name: string;
  created: number;
  n: number;
  players: Player[];
  rounds: Round[];
}

/** Everything saved on the phone (same shape the first version of the page saved). */
export interface SavedState {
  games: Game[];
  openId: string | null;
}
