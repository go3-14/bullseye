import { describe, expect, it } from "vitest";
import { newCurrentTracker } from "./current";
import type { CricsheetMatch } from "./cricsheet";

// Synthetic fixtures shaped like Cricsheet match info.
const match = (date: string, players: Record<string, string[]>, over: Partial<NonNullable<CricsheetMatch["info"]>> = {}): CricsheetMatch => ({
  info: {
    gender: "male", team_type: "international", match_type: "ODI", dates: [date],
    players,
    registry: { people: { "A One": "a1", "B Two": "b2", "C Three": "c3", "Ump": "u9" } },
    ...over,
  },
});

describe("newCurrentTracker", () => {
  it("keeps each player's latest match and team", () => {
    const t = newCurrentTracker();
    t.add(match("2023-05-01", { India: ["A One"], Nepal: ["B Two"] }));
    t.add(match("2025-02-01", { India: ["A One"], Australia: ["C Three"] }));
    const sel = t.select("2024-01-01");
    expect(sel.map((p) => [p.id, p.team, p.lastMatch])).toEqual([["c3", "Australia", "2025-02-01"], ["a1", "India", "2025-02-01"]]);
  });

  it("excludes associates, women's matches, non-internationals and other match types", () => {
    const t = newCurrentTracker();
    t.add(match("2025-01-01", { Nepal: ["B Two"] }));
    t.add(match("2025-01-01", { India: ["A One"] }, { gender: "female" }));
    t.add(match("2025-01-01", { India: ["A One"] }, { team_type: "club" }));
    t.add(match("2025-01-01", { India: ["A One"] }, { match_type: "MDM" }));
    expect(t.select("2024-01-01")).toEqual([]);
  });

  it("uses the latest match even if an earlier one was for a full member", () => {
    const t = newCurrentTracker();
    t.add(match("2024-03-01", { Ireland: ["B Two"] }));
    t.add(match("2025-03-01", { Scotland: ["B Two"] }));
    expect(t.select("2024-01-01")).toEqual([]);
  });

  it("never lists officials (only players in the playing lists)", () => {
    const t = newCurrentTracker();
    t.add(match("2025-01-01", { India: ["A One"] }));
    expect(t.select("2024-01-01").some((p) => p.id === "u9")).toBe(false);
  });
});
