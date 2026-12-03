import { describe, expect, it } from "vitest";
import { formatFromLabel, parseCount, parseCricinfoProfile } from "./cricinfo";

/*
 * SYNTHETIC fixtures. They follow the table layout this parser assumes
 * (a batting table with Mat/Runs/HS and a bowling table with Mat/Wkts, one row
 * per format) with made-up numbers. They prove the parsing logic only. They do
 * NOT prove that real Cricinfo pages look like this.
 */
const BATTING = `
<table>
  <thead><tr><th></th><th>Mat</th><th>Inns</th><th>NO</th><th>Runs</th><th>HS</th><th>Ave</th></tr></thead>
  <tbody>
    <tr><td>Tests</td><td>100</td><td>180</td><td>10</td><td>9,000</td><td>200</td><td>50.0</td></tr>
    <tr><td>ODIs</td><td>200</td><td>190</td><td>20</td><td>10,500</td><td>180</td><td>55.0</td></tr>
    <tr><td>T20Is</td><td>50</td><td>45</td><td>8</td><td>1,500</td><td>90</td><td>40.0</td></tr>
    <tr><td>First-class</td><td>150</td><td>260</td><td>12</td><td>99,999</td><td>250</td><td>51.0</td></tr>
    <tr><td>T20</td><td>300</td><td>290</td><td>30</td><td>88,888</td><td>120</td><td>38.0</td></tr>
  </tbody>
</table>`;

const BOWLING = `
<table>
  <thead><tr><th></th><th>Mat</th><th>Inns</th><th>Balls</th><th>Runs</th><th>Wkts</th><th>BBI</th></tr></thead>
  <tbody>
    <tr><td>Tests</td><td>100</td><td>20</td><td>300</td><td>150</td><td>4</td><td>2/10</td></tr>
    <tr><td>ODIs</td><td>200</td><td>30</td><td>400</td><td>300</td><td>-</td><td>-</td></tr>
    <tr><td>T20Is</td><td>50</td><td>-</td><td>-</td><td>-</td><td>-</td><td>-</td></tr>
  </tbody>
</table>`;

const page = (body: string, title = "<h1>Test Player</h1>") => `<html><body>${title}${body}</body></html>`;

describe("parseCount", () => {
  it("parses numbers, thousands separators and dashes", () => {
    expect(parseCount("12,400")).toBe(12400);
    expect(parseCount(12400)).toBe(12400);
    expect(parseCount("-")).toBe(0);
    expect(parseCount("")).toBe(0);
  });
  it("rejects anything else", () => {
    expect(parseCount("n/a")).toBeNull();
    expect(parseCount("12.5")).toBeNull();
    expect(parseCount(-3)).toBeNull();
    expect(parseCount(undefined)).toBeNull();
  });
});

describe("formatFromLabel", () => {
  it("recognises international formats only", () => {
    expect(formatFromLabel("Tests")).toBe("test");
    expect(formatFromLabel("ODIs")).toBe("odi");
    expect(formatFromLabel("T20Is")).toBe("t20i");
    expect(formatFromLabel("T20")).toBeNull();
    expect(formatFromLabel("First-class")).toBeNull();
  });
});

describe("parseCricinfoProfile (html tables)", () => {
  it("reads runs and wickets per international format, ignoring other formats", () => {
    const r = parseCricinfoProfile(page(BATTING + BOWLING))!;
    expect(r.strategy).toBe("html-table");
    expect(r.name).toBe("Test Player");
    expect(r.runs).toEqual({ test: 9000, odi: 10500, t20i: 1500 });
    expect(r.wickets).toEqual({ test: 4, odi: 0, t20i: 0 });
    expect(r.matches).toEqual({ test: 100, odi: 200, t20i: 50 });
    expect(r.battingFound && r.bowlingFound).toBe(true);
  });

  it("does not mistake the bowling table's Runs column for batting runs", () => {
    const r = parseCricinfoProfile(page(BOWLING + BATTING))!;
    expect(r.runs.test).toBe(9000);
    expect(r.wickets.test).toBe(4);
  });

  it("treats a format with no row as zero", () => {
    const noT20 = BATTING.replace(/<tr><td>T20Is[\s\S]*?<\/tr>/, "");
    const r = parseCricinfoProfile(page(noT20 + BOWLING))!;
    expect(r.runs.t20i).toBe(0);
  });

  it("flags a missing bowling table instead of reading it as zero wickets", () => {
    const r = parseCricinfoProfile(page(BATTING))!;
    expect(r.battingFound).toBe(true);
    expect(r.bowlingFound).toBe(false);
  });

  it("rejects a malformed table", () => {
    const bad = BATTING.replace("9,000", "oops");
    expect(parseCricinfoProfile(page(bad))).toBeNull();
  });

  it("returns null for a page with no career tables", () => {
    expect(parseCricinfoProfile("<html><body><h1>Not a player</h1></body></html>")).toBeNull();
  });

  it("falls back to the og:title when there is no h1", () => {
    const html = `<html><head><meta property="og:title" content="Some Name Profile - Cricinfo"></head><body>${BATTING}${BOWLING}</body></html>`;
    expect(parseCricinfoProfile(html)!.name).toBe("Some Name");
  });
});

describe("parseCricinfoProfile (embedded JSON fallback)", () => {
  const data = {
    props: {
      pageProps: {
        content: {
          careerAverages: {
            batting: [
              { format: "Tests", mat: 10, runs: "1,234" },
              { format: "ODIs", mat: 20, runs: 456 },
              { format: "Ranji", mat: 30, runs: 9999 },
            ],
            bowling: [
              { format: "Tests", mat: 10, wkts: 7 },
              { format: "T20Is", mat: 5, wkts: "-" },
            ],
          },
        },
      },
    },
  };
  const html = `<html><body><h1>JSON Player</h1><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></body></html>`;

  it("reads row-like objects labelled with international formats", () => {
    const r = parseCricinfoProfile(html)!;
    expect(r.strategy).toBe("next-data");
    expect(r.runs).toEqual({ test: 1234, odi: 456, t20i: 0 });
    expect(r.wickets).toEqual({ test: 7, odi: 0, t20i: 0 });
    expect(r.battingFound && r.bowlingFound).toBe(true);
  });

  it("survives invalid JSON", () => {
    expect(parseCricinfoProfile(`<html><script id="__NEXT_DATA__">{oops</script></html>`)).toBeNull();
  });
});

import { describePage } from "./cricinfo";

describe("describePage", () => {
  it("summarises tables for probing", () => {
    const d = describePage(page(BATTING + BOWLING));
    expect(d.h1).toBe("Test Player");
    expect(d.hasNextData).toBe(false);
    expect(d.tables).toHaveLength(2);
    expect(d.tables[0]!.headers).toContain("Runs");
    expect(d.tables[1]!.firstColumn).toEqual(["Tests", "ODIs", "T20Is"]);
  });
});
