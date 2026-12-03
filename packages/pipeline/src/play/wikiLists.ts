import * as cheerio from "cheerio";

/**
 * Parse Wikipedia's per-country player lists ("List of X Test / ODI /
 * Twenty20 International cricketers"). Each table has a grouped header
 * (General / Batting / Bowling / Fielding) and one row per player with their
 * career figures for that country in that format.
 */

export interface ListRow {
  /** Wikipedia article title of the player (from the name link), or "~" + name when the name has no article link. */
  title: string;
  /** Name as printed in the list. */
  name: string;
  matches: number;
  runs: number;
  wickets: number;
  /** Year of the player's latest match in this list (0 if unknown). */
  last: number;
}

/** "1,382" -> 1382; dashes / blanks -> 0; anything else -> null. */
export function parseListNumber(text: string): number | null {
  const t = text.replace(/\[[^\]]*\]/g, "").replace(/[,\s *†‡§¶]/g, "");
  if (t === "" || /^[-–—]+$/.test(t)) return 0;
  return /^\d+$/.test(t) ? Number(t) : null;
}

/** Article title from an href like "/wiki/Asghar_Afghan" (or null for red links / anchors). */
export function titleFromHref(href: string | undefined): string | null {
  if (!href || !href.startsWith("/wiki/")) return null;
  const t = decodeURIComponent(href.slice(6).split("#")[0]!).replace(/_/g, " ");
  return t.includes(":") ? null : t;
}

type Cell = { text: string; el: cheerio.Cheerio<any> };

/** Expand rows (with colspan / rowspan) into a rectangular grid. */
function grid($: cheerio.CheerioAPI, rows: any[]): (Cell | null)[][] {
  const out: (Cell | null)[][] = [];
  rows.forEach((tr, r) => {
    out[r] = out[r] ?? [];
    let c = 0;
    $(tr).children("th,td").each((_, cell) => {
      while (out[r]![c]) c++;
      const cs = Math.max(1, Number($(cell).attr("colspan")) || 1);
      const rs = Math.max(1, Number($(cell).attr("rowspan")) || 1);
      const value: Cell = { text: $(cell).text().replace(/\s+/g, " ").trim(), el: $(cell) };
      for (let dr = 0; dr < rs; dr++) {
        out[r + dr] = out[r + dr] ?? [];
        for (let dc = 0; dc < cs; dc++) out[r + dr]![c + dc] = value;
      }
      c += cs;
    });
  });
  return out;
}

export function parseListTables(html: string): ListRow[] {
  const $ = cheerio.load(html);
  const out: ListRow[] = [];
  $("table.wikitable").each((_, table) => {
    const rows = $(table).find("tr").toArray();
    // Header rows: everything before the first row that contains a <td>.
    const firstBody = rows.findIndex((tr) => $(tr).children("td").length > 0);
    if (firstBody <= 0) return;
    const g = grid($, rows);
    const width = Math.max(...g.map((r) => r.length));
    const path = (c: number) =>
      g.slice(0, firstBody).map((r) => (r[c]?.text ?? "").replace(/\[[^\]]*\]/g, "").trim().toLowerCase()).filter((v, i, a) => v && a.indexOf(v) === i);
    // Some lists put the group row (Batting / Bowling) above the column names, others below,
    // so a column label may be at any header level.
    const find = (re: RegExp, group?: RegExp) => {
      for (let c = 0; c < width; c++) if (path(c).some((p) => re.test(p)) && (!group || path(c).some((p) => group.test(p)))) return c;
      return -1;
    };
    const nameCol = find(/^(name|player)$/);
    let runsCol = find(/^runs$/, /batting/);
    if (runsCol < 0) runsCol = find(/^runs$/);
    let wktCol = find(/^(wkts?|wickets|w)$/, /bowling/);
    if (wktCol < 0) wktCol = find(/^(wkts?|wickets)$/);
    const matCol = find(/^(mat|matches|m)$/);
    const lastCol = find(/^last$/);
    if (nameCol < 0 || (runsCol < 0 && wktCol < 0)) return;

    for (let r = firstBody; r < g.length; r++) {
      const row = g[r]!;
      const nameCell = row[nameCol];
      if (!nameCell) continue;
      const link = nameCell.el.find("a").filter((_, a) => !!titleFromHref($(a).attr("href"))).first();
      const linked = titleFromHref(link.attr("href"));
      // Players without an article still count; they are keyed by name (the caller adds the country).
      const plain = nameCell.text.replace(/\[[^\]]*\]/g, "").replace(/[*†‡§¶]/g, "").replace(/\s+/g, " ").trim();
      if (!linked && !/^[\p{L}][\p{L}\p{M} .'’-]+$/u.test(plain)) continue;
      const title = linked ?? `~${plain}`;
      const num = (c: number) => (c >= 0 && row[c] ? parseListNumber(row[c]!.text) : 0);
      const runs = num(runsCol), wickets = num(wktCol), matches = num(matCol);
      if (runs === null || wickets === null) continue; // malformed row: skip rather than guess
      const lastYear = lastCol >= 0 && row[lastCol] ? Number((row[lastCol]!.text.match(/\d{4}/) ?? ["0"])[0]) : 0;
      out.push({ title, name: (linked && link.text().trim()) || plain, matches: matches ?? 0, runs, wickets, last: lastYear });
    }
  });
  return out;
}
