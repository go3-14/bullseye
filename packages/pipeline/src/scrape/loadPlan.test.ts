import { describe, expect, it } from "vitest";
import { cutoffDateOf, parseScrapedFile, planPlayerRows, toPlayerRow, toPlayerTotals } from "./loadPlan";
import type { ScrapedPlayer } from "./types";

const player = (over: Partial<ScrapedPlayer> = {}): ScrapedPlayer => ({
  cricinfoId: "253802",
  cricsheetId: "ba607b88",
  name: "Virat Kohli",
  cricsheetName: "V Kohli",
  runs: { test: 1, odi: 2, t20i: 3 },
  wickets: { test: 0, odi: 0, t20i: 0 },
  matches: { test: 1, odi: 1, t20i: 1 },
  fetchedAt: "2026-12-02T10:00:00.000Z",
  ...over,
});

describe("toPlayerRow", () => {
  it("builds search text from the full name and the scorecard alias", () => {
    expect(toPlayerRow(player())).toEqual({
      cricinfo_id: "253802",
      external_id: "ba607b88",
      canonical_name: "Virat Kohli",
      aliases: ["V Kohli"],
      search_text: "virat kohli v kohli",
    });
  });
  it("omits external_id and the alias when not available or identical", () => {
    const r = toPlayerRow(player({ cricsheetId: null, cricsheetName: null }));
    expect(r).not.toHaveProperty("external_id");
    expect(r.aliases).toEqual([]);
    expect(r.search_text).toBe("virat kohli");
  });
});

describe("planPlayerRows", () => {
  it("splits players by whether Cricsheet knows them", () => {
    const { withCricsheet, withoutCricsheet } = planPlayerRows([
      player(),
      player({ cricinfoId: "1", cricsheetId: null, name: "Old Legend" }),
    ]);
    expect(withCricsheet.map((r) => r.cricinfo_id)).toEqual(["253802"]);
    expect(withoutCricsheet.map((r) => r.cricinfo_id)).toEqual(["1"]);
  });
});

describe("helpers", () => {
  it("keys totals by Cricinfo id and uses the fetch date as cutoff", () => {
    expect(toPlayerTotals(player()).externalId).toBe("253802");
    expect(cutoffDateOf(player())).toBe("2026-12-02");
  });
});

describe("parseScrapedFile", () => {
  const file = (players: unknown[]): string =>
    JSON.stringify({ version: 1, generatedAt: "x", source: "cricinfo", players, issues: [] });

  it("accepts a valid file", () => {
    expect(parseScrapedFile(file([player()])).players).toHaveLength(1);
  });
  it("rejects bad JSON, wrong version and wrong source", () => {
    expect(() => parseScrapedFile("{oops")).toThrow(/valid JSON/);
    expect(() => parseScrapedFile(JSON.stringify({ version: 2, source: "cricinfo", players: [] }))).toThrow(/unexpected format/);
    expect(() => parseScrapedFile(JSON.stringify({ version: 1, source: "cricsheet", players: [] }))).toThrow(/unexpected format/);
  });
  it("rejects invalid player entries", () => {
    expect(() => parseScrapedFile(file([player({ cricinfoId: "abc" })]))).toThrow(/invalid player/);
    expect(() => parseScrapedFile(file([player({ name: " " })]))).toThrow(/invalid player/);
    expect(() => parseScrapedFile(file([player({ runs: { test: -1, odi: 0, t20i: 0 } })]))).toThrow(/invalid player/);
    expect(() => parseScrapedFile(file([player({ fetchedAt: "yesterday" })]))).toThrow(/invalid player/);
  });
});
