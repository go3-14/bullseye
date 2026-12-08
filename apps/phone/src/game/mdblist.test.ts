import { describe, expect, it } from "vitest";
import movie from "./fixtures/movie-heat.json";
import full from "./fixtures/movie-heat-full.json";
import heat from "./fixtures/search-heat.json";
import { MdbError, filmInfo, filmRatings, infoLine, parseInfo, parseRatings, parseSearch, posterAt, searchFilms, splitYear } from "./mdblist";

/** A stand-in for fetch that records each request and answers from `reply`. */
function fake(reply: (url: URL) => { status?: number; body: unknown }) {
  const urls: URL[] = [];
  const fetcher = (async (u: string) => {
    const url = new URL(u);
    urls.push(url);
    const { status = 200, body } = reply(url);
    return new Response(JSON.stringify(body), { status });
  }) as typeof fetch;
  return { fetcher, urls };
}

const problem = (p: Promise<unknown>) => p.then(() => "none", (e) => (e instanceof MdbError ? e.problem : "not ours"));

describe("real responses", () => {
  it("reads search results", () => {
    expect(parseSearch(heat)[0]).toEqual({ ref: "949", title: "Heat", year: 1995 });
  });

  it("reads Letterboxd out of 5 and IMDb out of 10, in tenths", () => {
    expect(parseRatings(movie)).toEqual({ letterboxd: 43, imdb: 83, link: "https://letterboxd.com/film/heat-1995/", updated: movie.updated.slice(0, 10) });
  });

  it("gets the same Letterboxd rating when the value comes out of 10", () => {
    expect(parseRatings({ ratings: [{ source: "letterboxd", value: 8.6, score: 86 }] }).letterboxd).toBe(43);
  });

  it("treats missing ratings as none, and ignores odd links", () => {
    const r = parseRatings({ ratings: [{ source: "letterboxd", value: null, score: null, url: "https://elsewhere.example/" }] });
    expect(r).toEqual({ letterboxd: null, imdb: null, link: null, updated: null });
  });
});

describe("searching", () => {
  it("separates a trailing year from the title", () => {
    expect(splitYear("heat 1995", 2026)).toEqual({ title: "heat", year: 1995 });
    expect(splitYear("blade runner 2049", 2026)).toEqual({ title: "blade runner 2049", year: null });
    expect(splitYear("1917", 2026)).toEqual({ title: "1917", year: null });
  });

  it("sends the year as a filter", async () => {
    const f = fake(() => ({ body: heat }));
    await searchFilms("heat 1995", "k", undefined, f.fetcher);
    expect(f.urls).toHaveLength(1);
    expect(f.urls[0]!.searchParams.get("year")).toBe("1995");
  });

  it("tries again without the year when the number was part of the title", async () => {
    const f = fake((u) => ({ body: u.searchParams.has("year") ? { search: [] } : heat }));
    expect(await searchFilms("wonder woman 1984", "k", undefined, f.fetcher)).not.toHaveLength(0);
    expect(f.urls[1]!.searchParams.get("query")).toBe("wonder woman 1984");
  });

  it("gets past punctuation by searching the first word", async () => {
    const dune = { search: [{ title: "Dune", year: 2021, ids: { tmdbid: 1 } }, { title: "Dune: Part Two", year: 2024, ids: { tmdbid: 2 } }] };
    const f = fake((u) => ({ body: u.searchParams.get("query") === "dune" ? dune : { search: [] } }));
    expect((await searchFilms("dune part two", "k", undefined, f.fetcher)).map((x) => x.title)).toEqual(["Dune: Part Two"]);
  });
});

describe("problems", () => {
  it("says what went wrong", async () => {
    const answers = (status: number) => fake(() => ({ status, body: { error: "x" } })).fetcher;
    expect(await problem(filmRatings("1", "k", undefined, answers(401)))).toBe("key");
    expect(await problem(filmRatings("1", "k", undefined, answers(429)))).toBe("limit");
    expect(await problem(filmRatings("1", "k", undefined, answers(500)))).toBe("other");
    expect(await problem(filmRatings("1", "k", undefined, (() => Promise.reject(new TypeError("down"))) as typeof fetch))).toBe("offline");
    expect(await problem(searchFilms("heat", "k", undefined, fake(() => ({ body: {} })).fetcher))).toBe("other");
  });
});

describe("film details for the preview", () => {
  it("reads the poster at a small size, tagline, runtime, genres and the start of the plot", () => {
    const info = parseInfo(full);
    expect(info).toMatchObject({
      poster: "https://image.tmdb.org/t/p/w342/umSVjVdbVwtx5ryCA2QXL44Durm.jpg",
      tagline: "A Los Angeles crime saga.",
      runtime: 170,
      genres: ["Action", "Crime", "Drama"],
      certification: "MA 15+",
      country: "US",
    });
    expect(info.blurb!.length).toBeLessThanOrEqual(161);
    expect(info.blurb).toMatch(/^Obsessive master thief .*\S…$/);
  });

  it("never carries a rating", () => {
    const shown = JSON.stringify(parseInfo(full));
    expect(Object.keys(parseInfo(full)).sort()).toEqual(["blurb", "certification", "country", "genres", "poster", "runtime", "tagline"]);
    for (const n of ["83", "84", "86", "8.3", "4.3"]) expect(shown).not.toContain(`:${n}`);
  });

  it("drops posters from anywhere but TMDB, and copes with missing fields", () => {
    expect(posterAt("https://evil.example/t/p/original/a.jpg", "w92")).toBeNull();
    expect(posterAt("https://image.tmdb.org/t/p/original/a.jpg", "w92")).toBe("https://image.tmdb.org/t/p/w92/a.jpg");
    expect(parseInfo({ poster: null, runtime: 0, genres: "Drama", tagline: "  " }))
      .toEqual({ poster: null, tagline: null, runtime: null, genres: [], certification: null, country: null, blurb: null });
  });

  it("sums a film up in one line", () => {
    expect(infoLine(1995, parseInfo(full))).toBe("1995 · 2h 50m · Action, Crime, Drama");
    expect(infoLine(null, { ...parseInfo(full), runtime: 45, genres: [] })).toBe("45m");
    expect(infoLine(2021, null)).toBe("2021");
  });

  it("asks once per film", async () => {
    const { fetcher, urls } = fake(() => ({ body: full }));
    await filmInfo("949", "k", undefined, fetcher);
    await filmInfo("949", "k", undefined, fetcher);
    expect(urls).toHaveLength(1);
    expect(urls[0]!.pathname).toBe("/tmdb/movie/949/");
  });
});
