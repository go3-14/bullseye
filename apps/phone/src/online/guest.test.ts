import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_NAME } from "@cricket/shared";

type GuestModule = typeof import("./guest");

const KEY = "bullseye-guest-v1";
const TOKEN = "0123456789abcdef0123456789abcdef";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => { data.set(k, v); },
  };
}

/** A fresh copy of the module, so its cached guest starts empty. */
async function fresh(): Promise<GuestModule> {
  vi.resetModules();
  return import("./guest");
}

beforeEach(() => { vi.unstubAllGlobals(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("names and tokens", () => {
  it("makes 32 hex character tokens, different each time", async () => {
    const { newToken } = await fresh();
    const a = newToken();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(newToken()).not.toBe(a);
  });

  it("makes names that always fit, for every combination", async () => {
    const { NAME_PARTS, randomName } = await fresh();
    for (const adjective of NAME_PARTS.adjectives) {
      for (const role of NAME_PARTS.roles) {
        expect(`${adjective} ${role} 99`.length).toBeLessThanOrEqual(MAX_NAME);
      }
    }
    for (let i = 0; i < 200; i++) expect(randomName().length).toBeLessThanOrEqual(MAX_NAME);
  });

  it("builds a name from its parts", async () => {
    const { NAME_PARTS, randomName } = await fresh();
    const name = randomName(() => 0);
    expect(name).toBe(`${NAME_PARTS.adjectives[0]} ${NAME_PARTS.roles[0]} 1`);
  });
});

describe("saved guest", () => {
  it("creates a guest the first time and keeps it", async () => {
    const storage = memoryStorage();
    vi.stubGlobal("localStorage", storage);
    const { getGuest } = await fresh();
    const first = getGuest();
    expect(first.token).toMatch(/^[0-9a-f]{32}$/);
    expect(first.name.length).toBeGreaterThan(0);
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual(first);
    expect(getGuest()).toEqual(first);
  });

  it("loads the guest already saved", async () => {
    vi.stubGlobal("localStorage", memoryStorage({ [KEY]: JSON.stringify({ token: TOKEN, name: "Old Hand" }) }));
    const { getGuest } = await fresh();
    expect(getGuest()).toEqual({ token: TOKEN, name: "Old Hand" });
  });

  it("replaces saved text that is not a valid guest", async () => {
    const storage = memoryStorage({ [KEY]: JSON.stringify({ token: "short", name: "x" }) });
    vi.stubGlobal("localStorage", storage);
    const { getGuest } = await fresh();
    const guest = getGuest();
    expect(guest.token).toMatch(/^[0-9a-f]{32}$/);
    expect(guest.token).not.toBe("short");
  });

  it("saves a new name and keeps the token", async () => {
    const storage = memoryStorage({ [KEY]: JSON.stringify({ token: TOKEN, name: "Old Hand" }) });
    vi.stubGlobal("localStorage", storage);
    const { getGuest, saveGuestName } = await fresh();
    saveGuestName("New Name");
    expect(getGuest()).toEqual({ token: TOKEN, name: "New Name" });
    expect(JSON.parse(storage.data.get(KEY)!)).toEqual({ token: TOKEN, name: "New Name" });
  });

  it("keeps one guest for the page when storage is blocked", async () => {
    const blocked = {
      getItem: () => { throw new Error("blocked"); },
      setItem: () => { throw new Error("blocked"); },
    };
    vi.stubGlobal("localStorage", blocked);
    const { getGuest, saveGuestName } = await fresh();
    const guest = getGuest();
    expect(getGuest()).toBe(guest);
    saveGuestName("Kept");
    expect(getGuest()).toEqual({ token: guest.token, name: "Kept" });
  });
});

describe("parseGuest", () => {
  it("rejects anything that isn't a guest", async () => {
    const { parseGuest } = await fresh();
    expect(parseGuest(null)).toBeNull();
    expect(parseGuest("nope")).toBeNull();
    expect(parseGuest("null")).toBeNull();
    expect(parseGuest(JSON.stringify({ token: TOKEN, name: "   " }))).toBeNull();
    expect(parseGuest(JSON.stringify({ token: TOKEN, name: "x".repeat(MAX_NAME + 1) }))).toBeNull();
    expect(parseGuest(JSON.stringify({ token: TOKEN.toUpperCase(), name: "Fine" }))).toBeNull();
    expect(parseGuest(JSON.stringify({ token: TOKEN, name: "Fine" }))).toEqual({ token: TOKEN, name: "Fine" });
  });
});
