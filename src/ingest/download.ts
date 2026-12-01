import { readFileSync } from "node:fs";
import { strFromU8, unzipSync } from "fflate";
import { addMatch, newAggregate, type AggregateResult, type CricsheetMatch } from "./cricsheet";

export const CRICSHEET_ARCHIVES = ["tests_json.zip", "odis_json.zip", "t20s_json.zip"];

const baseUrl = () => process.env.CRICSHEET_BASE_URL ?? "https://cricsheet.org/downloads";

/** Read local zip files, or download the three international archives. */
export async function loadZips(files: string[]): Promise<Uint8Array[]> {
  if (files.length) return files.map((f) => new Uint8Array(readFileSync(f)));
  const out: Uint8Array[] = [];
  for (const name of CRICSHEET_ARCHIVES) {
    const url = `${baseUrl()}/${name}`;
    console.log(`Downloading ${url}`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
    out.push(new Uint8Array(await res.arrayBuffer()));
  }
  return out;
}

/** Call `fn` for every match JSON in the archives. */
export function forEachMatch(zips: Uint8Array[], fn: (m: CricsheetMatch) => void): void {
  for (const zip of zips) {
    const entries = unzipSync(zip, { filter: (f) => f.name.endsWith(".json") });
    for (const data of Object.values(entries)) fn(JSON.parse(strFromU8(data)) as CricsheetMatch);
  }
}

export function aggregateZips(zips: Uint8Array[], genders: string[]): AggregateResult {
  const agg = newAggregate();
  forEachMatch(zips, (m) => addMatch(agg, m, { genders }));
  return agg;
}

/** Cricsheet's player register: maps Cricsheet ids to Cricinfo ids and names. */
export async function loadPeopleCsv(file?: string): Promise<string> {
  if (file) return readFileSync(file, "utf8");
  const url = process.env.CRICSHEET_PEOPLE_URL ?? "https://cricsheet.org/register/people.csv";
  console.log(`Downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to download ${url}: ${res.status}`);
  return res.text();
}
