/**
 * Films and their ratings from MDBList (https://mdblist.com), called straight from the browser
 * with the user's own free key. Only plain GET requests are used: the service rejects the
 * browser's preflight check, so its batch (POST) calls don't work from a web page.
 */
const API = "https://api.mdblist.com";

export interface Film {
  /** TMDB id. */
  ref: string;
  title: string;
  year: number | null;
}

export interface Ratings {
  /** Stored scores (tenths), or null when the film has no rating yet. */
  letterboxd: number | null;
  imdb: number | null;
  link: string | null;
  /** Date MDBList last refreshed the film, YYYY-MM-DD. */
  updated: string | null;
}

export type MdbProblem = "key" | "limit" | "offline" | "other";

export const PROBLEMS: Record<MdbProblem, string> = {
  key: "MDBList didn't accept the key. Check it on the home screen.",
  limit: "Today's MDBList requests are used up. They reset at midnight UTC.",
  offline: "Can't reach MDBList. Check your internet connection.",
  other: "MDBList didn't answer properly. Try again in a moment.",
};

export class MdbError extends Error {
  constructor(readonly problem: MdbProblem) {
    super(PROBLEMS[problem]);
  }
}

type Fetcher = typeof fetch;

async function get(path: string, params: Record<string, string>, key: string, signal?: AbortSignal, fetcher: Fetcher = fetch): Promise<unknown> {
  let res: Response;
  try {
    res = await fetcher(`${API}${path}?${new URLSearchParams({ ...params, apikey: key })}`, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new MdbError("offline");
  }
  if (res.status === 401 || res.status === 403) throw new MdbError("key");
  if (res.status === 429) throw new MdbError("limit");
  if (!res.ok) throw new MdbError("other");
  try {
    return await res.json();
  } catch {
    throw new MdbError("other");
  }
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null ? (v as Obj) : {});
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseSearch(body: unknown): Film[] {
  const list = obj(body).search;
  if (!Array.isArray(list)) throw new MdbError("other");
  return list.flatMap((raw) => {
    const f = obj(raw), id = num(obj(f.ids).tmdbid);
    return id != null && typeof f.title === "string" ? [{ ref: String(id), title: f.title, year: num(f.year) || null }] : [];
  });
}

export function parseRatings(body: unknown): Ratings {
  const m = obj(body);
  if (!Array.isArray(m.ratings)) throw new MdbError("other");
  const by = new Map(m.ratings.map((r) => [obj(r).source, obj(r)]));
  // `score` is out of 100 for every source. Letterboxd's `value` is out of 5 or 10 depending on the call, so don't use it.
  const score = (source: string) => {
    const s = num(by.get(source)?.score);
    return s != null && s > 0 && s <= 100 ? s : null;
  };
  const lb = score("letterboxd"), imdb = score("imdb");
  const path = by.get("letterboxd")?.url;
  return {
    letterboxd: lb == null ? null : Math.round(lb / 2),
    imdb: imdb == null ? null : Math.round(imdb),
    link: typeof path === "string" && /^\/film\/[a-z0-9-]+\/$/.test(path) ? `https://letterboxd.com${path}` : null,
    updated: typeof m.updated === "string" ? m.updated.slice(0, 10) : null,
  };
}

/** "heat 1995" -> title "heat", year 1995. A year on its own ("1917") is a title. */
export function splitYear(query: string, now = new Date().getFullYear()): { title: string; year: number | null } {
  const m = /^(.*\S)\s+\(?(\d{4})\)?$/.exec(query.trim());
  const year = m ? Number(m[2]) : 0;
  return m && year >= 1888 && year <= now + 3 ? { title: m[1]!, year } : { title: query.trim(), year: null };
}

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/**
 * Search by title. The service only matches titles from their start, so when nothing comes back:
 * a trailing number may be part of the title ("wonder woman 1984"), and punctuation may be in
 * the way ("dune part two"), so search the first word and keep titles containing the rest.
 */
export async function searchFilms(query: string, key: string, signal?: AbortSignal, fetcher?: Fetcher): Promise<Film[]> {
  const run = async (title: string, year: number | null, limit: number) =>
    parseSearch(await get("/search/movie", { query: title, limit: String(limit), ...(year ? { year: String(year) } : {}) }, key, signal, fetcher));
  const { title, year } = splitYear(query);
  let hits = await run(title, year, 12);
  if (!hits.length && year) hits = await run(query.trim(), null, 12);
  const words = plain(title).split(" ");
  if (!hits.length && words.length > 1 && words[0]!.length > 2) {
    const rest = words.slice(1);
    hits = (await run(words[0]!, year, 50)).filter((f) => { const t = plain(f.title); return rest.every((w) => t.includes(w)); }).slice(0, 12);
  }
  return hits;
}

export async function filmRatings(ref: string, key: string, signal?: AbortSignal, fetcher?: Fetcher): Promise<Ratings> {
  return parseRatings(await get(`/tmdb/movie/${encodeURIComponent(ref)}/`, {}, key, signal, fetcher));
}

