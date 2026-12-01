export interface PersonRecord {
  /** Cricsheet person identifier. */
  id: string;
  name: string;
  cricinfoId: string | null;
}

/** Minimal CSV line splitter that understands double-quoted fields. */
export function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

/** Parse Cricsheet's register (people.csv) into a map keyed by Cricsheet id. */
export function parsePeopleCsv(text: string): Map<string, PersonRecord> {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
  const header = splitCsvLine(lines[0] ?? "");
  const col = (name: string) => header.indexOf(name);
  const idCol = col("identifier");
  const nameCol = col("name");
  const cricinfoCol = col("key_cricinfo");
  if (idCol < 0 || nameCol < 0 || cricinfoCol < 0) {
    throw new Error("people.csv is missing identifier, name or key_cricinfo columns");
  }
  const out = new Map<string, PersonRecord>();
  for (const line of lines.slice(1)) {
    const f = splitCsvLine(line);
    const id = f[idCol]?.trim();
    if (!id) continue;
    const cricinfo = f[cricinfoCol]?.trim();
    out.set(id, { id, name: f[nameCol]?.trim() ?? "", cricinfoId: cricinfo && /^\d+$/.test(cricinfo) ? cricinfo : null });
  }
  return out;
}

export interface ExtraPlayer {
  cricinfoId: string;
  name: string;
}

/**
 * Parse the user-maintained list of extra players (for example older players
 * who are not in Cricsheet). Format: `cricinfo_id,name` per line. Lines
 * starting with `#` and a header line are ignored.
 */
export function parseExtraPlayers(text: string): ExtraPlayer[] {
  const out: ExtraPlayer[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const [id, ...rest] = splitCsvLine(line);
    if (!id || !/^\d+$/.test(id.trim())) continue; // skips the header row
    out.push({ cricinfoId: id.trim(), name: rest.join(",").trim() });
  }
  return out;
}
