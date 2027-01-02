import { CODE_ALPHABET, CODE_LENGTH, MAX_NAME } from "@cricket/shared";

/** A room code as typed: spaces and case ignored. Null when it can't be a code. */
export function normaliseCode(input: string): string | null {
  const code = input.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (code.length !== CODE_LENGTH) return null;
  for (const ch of code) if (!CODE_ALPHABET.includes(ch)) return null;
  return code;
}

/** The room in a page's query string (`?room=ABCDE`), or null. */
export function roomCodeFrom(search: string): string | null {
  return normaliseCode(new URLSearchParams(search).get("room") ?? "");
}

/** Trims, collapses spaces and limits the length. Null when nothing is left. */
export function cleanName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, " ").slice(0, MAX_NAME).trim();
  return name.length > 0 ? name : null;
}

const ROOM_KEY = "bullseye-room-v1";

/** The room this tab is in, so a refresh returns to it. Kept per tab, and optional if storage is blocked. */
export function lastRoom(): string | null {
  try {
    return sessionStorage.getItem(ROOM_KEY);
  } catch {
    return null;
  }
}

export function rememberRoom(code: string | null): void {
  try {
    if (code === null) sessionStorage.removeItem(ROOM_KEY);
    else sessionStorage.setItem(ROOM_KEY, code);
  } catch {
    // The player just has to tap Join again after a refresh.
  }
}
