import type { CricsheetMatch } from "./cricsheet";

/** The 12 ICC full members, as Cricsheet names their men's teams. */
export const FULL_MEMBERS = new Set([
  "Afghanistan", "Australia", "Bangladesh", "England", "India", "Ireland",
  "New Zealand", "Pakistan", "South Africa", "Sri Lanka", "West Indies", "Zimbabwe",
]);

export interface CurrentPlayer {
  /** Cricsheet person identifier. */
  id: string;
  name: string;
  /** Date of the player's latest men's international, YYYY-MM-DD. */
  lastMatch: string;
  /** Team in that latest match. */
  team: string;
}

const FORMATS = new Set(["Test", "ODI", "T20"]);

/**
 * Track each player's most recent men's international (Test, ODI, T20I) and
 * the team they played for in it. Call `add` for every match, then `select`.
 */
export function newCurrentTracker() {
  const latest = new Map<string, CurrentPlayer>();
  return {
    add(m: CricsheetMatch): void {
      const i = m.info;
      if (!i || i.gender !== "male" || i.team_type !== "international" || !FORMATS.has(i.match_type ?? "")) return;
      const people = i.registry?.people ?? {};
      const date = [...(i.dates ?? [])].sort().at(-1) ?? "";
      for (const [team, names] of Object.entries(i.players ?? {})) {
        for (const name of names) {
          const id = people[name];
          if (!id) continue;
          const prev = latest.get(id);
          if (!prev || date > prev.lastMatch) latest.set(id, { id, name, lastMatch: date, team });
        }
      }
    },
    /** Players whose latest international is on or after `since`, for one of `teams`. */
    select(since: string, teams: ReadonlySet<string> = FULL_MEMBERS): CurrentPlayer[] {
      return [...latest.values()]
        .filter((p) => p.lastMatch >= since && teams.has(p.team))
        .sort((a, b) => a.team.localeCompare(b.team) || a.name.localeCompare(b.name));
    },
  };
}
