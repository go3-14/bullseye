import type { RoomView } from "@cricket/shared";

/** Wins and streaks across online games, kept on this phone only. Separate from the saved solo games. */
export interface WinRecord {
  played: number;
  won: number;
  streak: number;
  best: number;
  /** Ids of the last games counted (newest last), so a game is never counted twice. */
  seen: string[];
}

export const RECORD_KEY = "bullseye-record-v1";
const SEEN_LIMIT = 50;
const EMPTY: WinRecord = { played: 0, won: 0, streak: 0, best: 0, seen: [] };

type Store = Pick<Storage, "getItem" | "setItem">;

/** Reads the record. Anything missing or unreadable gives an empty record. */
export function loadRecord(storage: Pick<Storage, "getItem"> | null = safeStorage()): WinRecord {
  try {
    const raw = storage?.getItem(RECORD_KEY);
    if (!raw) return { ...EMPTY, seen: [] };
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return { ...EMPTY, seen: [] };
    const o = v as Record<string, unknown>;
    const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 ? x : 0);
    const seen = Array.isArray(o.seen) ? o.seen.filter((s): s is string => typeof s === "string").slice(-SEEN_LIMIT) : [];
    return { played: num(o.played), won: num(o.won), streak: num(o.streak), best: num(o.best), seen };
  } catch {
    return { ...EMPTY, seen: [] };
  }
}

/**
 * Counts a finished online game: a room in the "over" phase with 2 or more players, once per game.
 * Returns the updated record, or null when this room adds nothing.
 */
export function recordGame(room: RoomView, storage: Store | null = safeStorage()): WinRecord | null {
  if (room.phase !== "over" || room.players.length < 2) return null;
  const before = loadRecord(storage);
  if (before.seen.includes(room.gameId)) return null;

  const won = room.winners.includes(room.you);
  const streak = won ? before.streak + 1 : 0;
  const next: WinRecord = {
    played: before.played + 1,
    won: before.won + (won ? 1 : 0),
    streak,
    best: Math.max(before.best, streak),
    seen: [...before.seen, room.gameId].slice(-SEEN_LIMIT),
  };
  try {
    storage?.setItem(RECORD_KEY, JSON.stringify(next));
  } catch {
    // Not kept; the count still shows for this visit.
  }
  return next;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
