import { MAX_NAME } from "@cricket/shared";

/** This phone's identity in online rooms. The token is the device's secret; the name is what others see. */
export interface Guest {
  token: string;
  name: string;
}

const KEY = "bullseye-guest-v1";

/** Short enough that any adjective, role and number together fit MAX_NAME (see guest.test.ts). */
export const NAME_PARTS = {
  adjectives: ["Silly", "Stumped", "Sticky", "Cheeky", "Lucky", "Gully", "Golden", "Nervy", "Bouncy"],
  roles: ["Mid-Off", "Short Leg", "Fine Leg", "Sweeper", "Googly", "Yorker", "Dibber", "Long Hop", "Bowler"],
};

let cached: Guest | null = null;

export function newToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomName(random: () => number = Math.random): string {
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const number = 1 + Math.floor(random() * 99);
  return `${pick(NAME_PARTS.adjectives)} ${pick(NAME_PARTS.roles)} ${number}`;
}

/** The saved guest, or null when the stored text is missing or not a valid guest. */
export function parseGuest(raw: string | null): Guest | null {
  if (raw === null) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== "object" || v === null) return null;
    const { token, name } = v as Partial<Record<keyof Guest, unknown>>;
    if (typeof token !== "string" || !/^[0-9a-f]{32}$/.test(token)) return null;
    if (typeof name !== "string" || name.trim().length === 0 || name.length > MAX_NAME) return null;
    return { token, name };
  } catch {
    return null;
  }
}

function write(guest: Guest): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(guest));
  } catch {
    // Storage is blocked: the guest lasts as long as the page does.
  }
}

function load(): Guest {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(KEY);
  } catch {
    stored = null;
  }
  const found = parseGuest(stored);
  if (found) return found;
  const fresh = { token: newToken(), name: randomName() };
  write(fresh);
  return fresh;
}

/** The same guest for the whole page, even when storage is blocked. */
export function getGuest(): Guest {
  cached ??= load();
  return cached;
}

export function saveGuestName(name: string): void {
  const next = { ...getGuest(), name };
  cached = next;
  write(next);
}
