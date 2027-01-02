import { beforeEach, describe, expect, it } from "vitest";
import type { RoomView } from "@cricket/shared";
import { RECORD_KEY, loadRecord, recordGame } from "./record";

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
  raw(key: string): string | undefined {
    return this.data.get(key);
  }
}

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "over",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players: [{ id: "p1", name: "Asha", status: "on", wins: 2 }, { id: "p2", name: "Ben", status: "on", wins: 1 }],
  round: null,
  used: { runs: [], wickets: [] },
  winners: ["p1"],
  ...over,
});

let store: MemoryStorage;
beforeEach(() => {
  store = new MemoryStorage();
});

describe("recordGame", () => {
  it("counts a win and starts a streak", () => {
    const r = recordGame(room(), store);
    expect(r).toEqual({ played: 1, won: 1, streak: 1, best: 1, seen: ["g1"] });
    expect(loadRecord(store)).toEqual(r);
  });

  it("counts a loss and resets the streak but keeps the best", () => {
    recordGame(room({ gameId: "a" }), store);
    recordGame(room({ gameId: "b" }), store);
    const lost = recordGame(room({ gameId: "c", winners: ["p2"] }), store);
    expect(lost).toMatchObject({ played: 3, won: 2, streak: 0, best: 2 });
  });

  it("counts shared wins", () => {
    const r = recordGame(room({ winners: ["p1", "p2"] }), store);
    expect(r).toMatchObject({ won: 1, streak: 1 });
  });

  it("counts a game once per gameId", () => {
    recordGame(room(), store);
    expect(recordGame(room(), store)).toBeNull();
    expect(loadRecord(store).played).toBe(1);
  });

  it("ignores rooms that are not over", () => {
    expect(recordGame(room({ phase: "picking" }), store)).toBeNull();
    expect(store.raw(RECORD_KEY)).toBeUndefined();
  });

  it("ignores a room with fewer than two players", () => {
    expect(recordGame(room({ players: [{ id: "p1", name: "Asha", status: "on", wins: 0 }] }), store)).toBeNull();
  });

  it("keeps only the last 50 game ids", () => {
    for (let i = 0; i < 55; i++) recordGame(room({ gameId: `g${i}` }), store);
    const seen = loadRecord(store).seen;
    expect(seen).toHaveLength(50);
    expect(seen[0]).toBe("g5");
    expect(seen[49]).toBe("g54");
  });

  it("never touches the saved solo games", () => {
    const solo = JSON.stringify({ games: [{ id: "x", name: "Solo", players: [], rounds: [] }], openId: null });
    store.setItem("cricket-target-games-v1", solo);
    recordGame(room(), store);
    recordGame(room({ gameId: "g2", winners: [] }), store);
    expect(store.getItem("cricket-target-games-v1")).toBe(solo);
  });

  it("works without storage and never throws", () => {
    expect(recordGame(room(), null)).toMatchObject({ played: 1, won: 1 });
    const broken = {
      getItem: () => { throw new Error("denied"); },
      setItem: () => { throw new Error("full"); },
    };
    expect(recordGame(room({ gameId: "z" }), broken)).toMatchObject({ played: 1 });
  });
});

describe("loadRecord", () => {
  it("gives an empty record when nothing is saved", () => {
    expect(loadRecord(store)).toEqual({ played: 0, won: 0, streak: 0, best: 0, seen: [] });
  });

  it("falls back to empty for broken data", () => {
    store.setItem(RECORD_KEY, "{not json");
    expect(loadRecord(store)).toEqual({ played: 0, won: 0, streak: 0, best: 0, seen: [] });
    store.setItem(RECORD_KEY, JSON.stringify({ played: "3", won: -1, streak: 2, best: 2, seen: ["a", 7] }));
    expect(loadRecord(store)).toEqual({ played: 0, won: 0, streak: 2, best: 2, seen: ["a"] });
  });

  it("does not throw when storage is unreadable", () => {
    const broken = { getItem: () => { throw new Error("denied"); } };
    expect(loadRecord(broken)).toEqual({ played: 0, won: 0, streak: 0, best: 0, seen: [] });
  });
});
