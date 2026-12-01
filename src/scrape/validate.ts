import type { FormatTotals } from "../ingest/cricsheet";

export interface Figures {
  runs: FormatTotals;
  wickets: FormatTotals;
}

const FORMATS = ["test", "odi", "t20i"] as const;

/**
 * Cricsheet only contains matches that have ball-by-ball records, so for any
 * player its per-format totals can never exceed the true career totals. If a
 * scraped figure is lower, the scrape (or the parser) is wrong.
 */
export function checkAgainstCricsheet(scraped: Figures, cricsheet: Figures): string[] {
  const problems: string[] = [];
  for (const stat of ["runs", "wickets"] as const) {
    for (const f of FORMATS) {
      if (scraped[stat][f] < cricsheet[stat][f]) {
        problems.push(
          `${stat} ${f}: scraped ${scraped[stat][f]} is below Cricsheet's ${cricsheet[stat][f]} (impossible)`,
        );
      }
    }
  }
  return problems;
}

export interface Anchor {
  cricinfoId: string;
  name: string;
  stat: "runs" | "wickets";
  format: (typeof FORMATS)[number];
  value: number;
}

/**
 * Published figures for retired careers whose totals no longer change.
 * Checked on 2026-12-01 against web sources (Sangakkara: 12,400 Test, 14,234
 * ODI, 1,382 T20I runs; Kohli: 9,230 Test and 4,188 T20I runs, retired from both).
 */
export const ANCHORS: Anchor[] = [
  { cricinfoId: "50710", name: "KC Sangakkara", stat: "runs", format: "test", value: 12400 },
  { cricinfoId: "50710", name: "KC Sangakkara", stat: "runs", format: "odi", value: 14234 },
  { cricinfoId: "50710", name: "KC Sangakkara", stat: "runs", format: "t20i", value: 1382 },
  { cricinfoId: "253802", name: "V Kohli", stat: "runs", format: "test", value: 9230 },
  { cricinfoId: "253802", name: "V Kohli", stat: "runs", format: "t20i", value: 4188 },
];

/** Compare any scraped anchor players against their published figures. */
export function checkAnchors(byCricinfoId: ReadonlyMap<string, Figures>): string[] {
  const problems: string[] = [];
  for (const a of ANCHORS) {
    const fig = byCricinfoId.get(a.cricinfoId);
    if (!fig) continue;
    const got = fig[a.stat][a.format];
    if (got !== a.value) problems.push(`${a.name} ${a.stat} ${a.format}: got ${got}, expected ${a.value}`);
  }
  return problems;
}
