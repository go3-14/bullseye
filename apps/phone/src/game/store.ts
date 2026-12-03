import type { SavedState } from "./types";

/** Same key and shape as the first version of the page, so saved games carry over. */
export const KEY = "cricket-target-games-v1";

export function loadState(storage: Pick<Storage, "getItem"> = localStorage): { state: SavedState; ok: boolean } {
  try {
    const s = JSON.parse(storage.getItem(KEY) ?? "null");
    if (s && Array.isArray(s.games)) return { state: { games: s.games, openId: s.openId ?? null }, ok: true };
    return { state: { games: [], openId: null }, ok: true };
  } catch {
    return { state: { games: [], openId: null }, ok: false };
  }
}

export function saveState(state: SavedState, storage: Pick<Storage, "setItem"> = localStorage): boolean {
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
