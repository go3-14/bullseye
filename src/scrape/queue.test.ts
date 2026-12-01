import { describe, expect, it } from "vitest";
import { BlockedError, runQueue, type Cache, type FetchResult } from "./queue";

function memoryCache(initial: Record<string, { at: Date; body: string }> = {}): Cache & { store: Map<string, { fetchedAt: Date; body: string }> } {
  const store = new Map(Object.entries(initial).map(([k, v]) => [k, { fetchedAt: v.at, body: v.body }]));
  return {
    store,
    get: async (id) => store.get(id) ?? null,
    set: async (id, body) => void store.set(id, { fetchedAt: new Date("2026-01-01"), body }),
  };
}

const base = (over: object) => ({
  sleep: async () => {},
  random: () => 0,
  now: () => new Date("2026-01-10"),
  ...over,
});

describe("runQueue", () => {
  it("fetches, caches and returns bodies", async () => {
    const cache = memoryCache();
    const calls: string[] = [];
    const res = await runQueue(base({
      ids: ["1", "2"], cache,
      fetcher: async (id: string): Promise<FetchResult> => { calls.push(id); return { status: 200, body: `page ${id}` }; },
    }) as never);
    expect(res.map((r) => [r.id, r.outcome, r.body])).toEqual([["1", "fetched", "page 1"], ["2", "fetched", "page 2"]]);
    expect(cache.store.get("2")!.body).toBe("page 2");
    expect(calls).toEqual(["1", "2"]);
  });

  it("serves fresh cache without fetching and refetches stale entries", async () => {
    const cache = memoryCache({
      fresh: { at: new Date("2026-01-09"), body: "old fresh" },
      stale: { at: new Date("2025-01-01"), body: "old stale" },
    });
    const calls: string[] = [];
    const res = await runQueue(base({
      ids: ["fresh", "stale"], cache, maxAgeMs: 30 * 86400_000,
      fetcher: async (id: string) => { calls.push(id); return { status: 200, body: "new" }; },
    }) as never);
    expect(res.map((r) => r.outcome)).toEqual(["cached", "fetched"]);
    expect(calls).toEqual(["stale"]);
  });

  it("records 404 as notfound and keeps going", async () => {
    const res = await runQueue(base({
      ids: ["gone", "ok"], cache: memoryCache(),
      fetcher: async (id: string) => (id === "gone" ? { status: 404, body: "" } : { status: 200, body: "x" }),
    }) as never);
    expect(res.map((r) => r.outcome)).toEqual(["notfound", "fetched"]);
  });

  it("retries 5xx with backoff and then succeeds", async () => {
    let n = 0;
    const sleeps: number[] = [];
    const res = await runQueue(base({
      ids: ["1"], cache: memoryCache(), sleep: async (ms: number) => void sleeps.push(ms),
      fetcher: async () => (++n < 3 ? { status: 503, body: "" } : { status: 200, body: "ok" }),
    }) as never);
    expect(res[0]!.outcome).toBe("fetched");
    expect(n).toBe(3);
    expect(sleeps.slice(0, 2)).toEqual([2000, 4000]);
  });

  it("gives up on a page after the retry budget and continues", async () => {
    const res = await runQueue(base({
      ids: ["bad", "ok"], cache: memoryCache(), maxRetries: 1,
      fetcher: async (id: string) => (id === "bad" ? { status: 500, body: "" } : { status: 200, body: "x" }),
    }) as never);
    expect(res.map((r) => r.outcome)).toEqual(["failed", "fetched"]);
  });

  it("treats thrown network errors as retryable failures", async () => {
    const res = await runQueue(base({
      ids: ["1"], cache: memoryCache(), maxRetries: 0,
      fetcher: async () => { throw new Error("ECONNRESET"); },
    }) as never);
    expect(res[0]).toMatchObject({ outcome: "failed", note: "network error: ECONNRESET" });
  });

  it("aborts with BlockedError after consecutive 403/429 responses", async () => {
    let calls = 0;
    await expect(runQueue(base({
      ids: ["1", "2", "3", "4", "5", "6", "7"], cache: memoryCache(), blockLimit: 3,
      fetcher: async () => { calls++; return { status: 429, body: "" }; },
    }) as never)).rejects.toBeInstanceOf(BlockedError);
    expect(calls).toBe(3);
  });

  it("resets the block counter after a success", async () => {
    const statuses = [403, 403, 200, 403, 403, 200];
    let i = 0;
    const res = await runQueue(base({
      ids: ["1", "2", "3", "4", "5", "6"], cache: memoryCache(), blockLimit: 3,
      fetcher: async () => ({ status: statuses[i++]!, body: "x" }),
    }) as never);
    expect(res.map((r) => r.outcome)).toEqual(["failed", "failed", "fetched", "failed", "failed", "fetched"]);
  });

  it("waits a jittered delay between network fetches only", async () => {
    const sleeps: number[] = [];
    await runQueue(base({
      ids: ["cached", "a", "b"], cache: memoryCache({ cached: { at: new Date("2026-01-09"), body: "c" } }),
      sleep: async (ms: number) => void sleeps.push(ms), random: () => 0.5,
      fetcher: async () => ({ status: 200, body: "x" }),
    }) as never);
    // One delay after "a" (not after the cached entry, not after the last page).
    expect(sleeps).toEqual([2250]);
  });
});
