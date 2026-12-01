import { describe, expect, it } from "vitest";
import { parseListNumber, parseListTables, titleFromHref } from "./wikiLists";

// Synthetic table with the header shape of Wikipedia's per-country lists (made-up players).
const TABLE = `
<table class="wikitable sortable plainrowheaders">
<caption>Testland T20I cricketers</caption>
<tr><th colspan="5">General</th><th colspan="5">Batting</th><th colspan="5">Bowling</th><th colspan="2">Fielding</th><th rowspan="2">Ref</th></tr>
<tr><th>Cap</th><th>Name</th><th>First</th><th>Last</th><th>Mat</th>
<th>Runs</th><th>HS</th><th>50</th><th>100</th><th>Avg</th>
<th>Balls</th><th>Runs</th><th>Wkt</th><th>BBI</th><th>Ave</th>
<th>Ca</th><th>St</th></tr>
<tr><td>1</td><th scope="row"><a href="/wiki/Alpha_One_(cricketer)">Alpha One</a> ‡</th><td>2010</td><td>2021</td><td>75</td>
<td>1,382</td><td>62</td><td>4</td><td>0</td><td>21.93</td>
<td>4</td><td>4</td><td>1</td><td>1/4</td><td>4.00</td><td>20</td><td>0</td><td>[7]</td></tr>
<tr><td>2</td><th scope="row"><a href="/wiki/Beta_Two">Beta Two</a></th><td>2010</td><td>2010</td><td>2</td>
<td>2</td><td>2*</td><td>0</td><td>0</td><td>–</td>
<td>544</td><td>700</td><td>35</td><td>4/22</td><td>16.57</td><td>3</td><td>0</td><td>[8]</td></tr>
<tr><td>3</td><th scope="row">Gamma No Link</th><td>2010</td><td>2010</td><td>1</td>
<td>5</td><td>5</td><td>0</td><td>0</td><td>5.00</td>
<td>–</td><td>–</td><td>–</td><td>–</td><td>–</td><td>0</td><td>0</td><td>[9]</td></tr>
</table>`;

describe("parseListTables", () => {
  it("reads batting runs and bowling wickets (not runs conceded) per player", () => {
    expect(parseListTables(TABLE)).toEqual([
      { title: "Alpha One (cricketer)", name: "Alpha One", matches: 75, runs: 1382, wickets: 1, last: 2021 },
      { title: "Beta Two", name: "Beta Two", matches: 2, runs: 2, wickets: 35, last: 2010 },
      { title: "~Gamma No Link", name: "Gamma No Link", matches: 1, runs: 5, wickets: 0, last: 2010 },
    ]);
  });

  it("handles a table without a Batting group by taking the first Runs column", () => {
    const t = `<table class="wikitable"><tr><th>Name</th><th>Mat</th><th>Runs</th><th>Wkts</th></tr>
      <tr><td><a href="/wiki/Delta">Delta</a></td><td>3</td><td>10</td><td>2</td></tr></table>`;
    expect(parseListTables(t)).toEqual([{ title: "Delta", name: "Delta", matches: 3, runs: 10, wickets: 2, last: 0 }]);
  });

  it("handles the group row placed below the column names", () => {
    const t = `<table class="wikitable plainrowheaders">
      <tr><th rowspan="2">Cap</th><th rowspan="2">Name</th><th rowspan="2">Mat</th><th>Runs</th><th>HS</th><th>Balls</th><th>Wkt</th><th rowspan="2">Ref</th></tr>
      <tr><th colspan="2">Batting</th><th colspan="2">Bowling</th></tr>
      <tr><td>1</td><th><a href="/wiki/Epsilon">Epsilon</a></th><td>8</td><td>259</td><td>44</td><td>12</td><td>–</td><td>[5]</td></tr></table>`;
    expect(parseListTables(t)).toEqual([{ title: "Epsilon", name: "Epsilon", matches: 8, runs: 259, wickets: 0, last: 0 }]);
  });

  it("keeps unlinked players keyed by name, and ignores footnote marks in headers", () => {
    const t = `<table class="wikitable"><tr><th>No.</th><th>Name[1]</th><th>Mat</th><th>Runs</th><th>Wkt</th></tr>
      <tr><td>1</td><th>Zeta Unlinked †</th><td>4</td><td>90</td><td>45</td></tr></table>`;
    expect(parseListTables(t)).toEqual([{ title: "~Zeta Unlinked", name: "Zeta Unlinked", matches: 4, runs: 90, wickets: 45, last: 0 }]);
  });

  it("ignores tables that are not player lists", () => {
    expect(parseListTables(`<table class="wikitable"><tr><th>Year</th><th>Venue</th></tr><tr><td>1</td><td>x</td></tr></table>`)).toEqual([]);
  });
});

describe("helpers", () => {
  it("parses list numbers", () => {
    expect(parseListNumber("1,382")).toBe(1382);
    expect(parseListNumber("–")).toBe(0);
    expect(parseListNumber("12[a]")).toBe(12);
    expect(parseListNumber("21.93")).toBeNull();
  });
  it("extracts article titles", () => {
    expect(titleFromHref("/wiki/Asghar_Afghan")).toBe("Asghar Afghan");
    expect(titleFromHref("/wiki/Mohammad_Nabi#Career")).toBe("Mohammad Nabi");
    expect(titleFromHref("/w/index.php?title=X&action=edit&redlink=1")).toBeNull();
    expect(titleFromHref("/wiki/File:X.jpg")).toBeNull();
  });
});
