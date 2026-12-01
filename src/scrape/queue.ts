export interface FetchResult {
  status: number;
  body: string;
}

export type Fetcher = (id: string) => Promise<FetchResult>;

export interface Cache {
  get(id: string): Promise<{ fetchedAt: Date; body: string } | null>;
  set(id: string, body: string): Promise<void>;
}

export type Outcome = "cached" | "fetched" | "notfound" | "failed";

export interface QueueResult {
  id: string;
  outcome: Outcome;
  /** Page HTML for "cached" and "fetched"; null otherwise. */
  body: string | null;
  note?: string;
}

export class BlockedError extends Error {
  constructor(public readonly consecutive: number, public readonly status: number) {
    super(
      `Stopped after ${consecutive} consecutive HTTP ${status} responses. ` +
        "The site is refusing automated requests. Wait a while, slow down, or try another network.",
    );
    this.name = "BlockedError";
  }
}

export interface QueueOptions {
  ids: string[];
  fetcher: Fetcher;
  cache: Cache;
  sleep: (ms: number) => Promise<void>;
  random: () => number;
  now: () => Date;
  /** Delay between network fetches, jittered between min and max. */
  minDelayMs?: number;
  maxDelayMs?: number;
  /** Re-fetch cached pages older than this. Omit to trust the cache forever. */
  maxAgeMs?: number;
  /** Retries for 5xx and network errors (not for 403/429/404). */
  maxRetries?: number;
  /** Abort after this many consecutive 403/429 responses. */
  blockLimit?: number;
  onResult?: (r: QueueResult, index: number, total: number) => void;
}

/**
 * Fetch pages one at a time, politely.
 *
 * - Cached pages are returned without touching the network.
 * - 404 is recorded and the queue moves on.
 * - 5xx and network errors are retried with exponential backoff.
 * - Repeated 403/429 aborts the whole run with BlockedError instead of hammering the site.
 */
export async function runQueue(opts: QueueOptions): Promise<QueueResult[]> {
  const {
    ids, fetcher, cache, sleep, random, now,
    minDelayMs = 1500, maxDelayMs = 3000, maxRetries = 3, blockLimit = 5,
  } = opts;
  const results: QueueResult[] = [];
  let blocked = 0;
  let lastBlockStatus = 403;

  const emit = (r: QueueResult, i: number) => {
    results.push(r);
    opts.onResult?.(r, i, ids.length);
  };

  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!;

    const hit = await cache.get(id);
    if (hit && (opts.maxAgeMs === undefined || now().getTime() - hit.fetchedAt.getTime() <= opts.maxAgeMs)) {
      emit({ id, outcome: "cached", body: hit.body }, i);
      continue;
    }

    let done = false;
    let result: QueueResult = { id, outcome: "failed", body: null };
    for (let attempt = 0; attempt <= maxRetries && !done; attempt++) {
      let res: FetchResult | null = null;
      try {
        res = await fetcher(id);
      } catch (e) {
        result = { id, outcome: "failed", body: null, note: `network error: ${(e as Error).message}` };
      }

      if (res) {
        if (res.status === 200) {
          blocked = 0;
          await cache.set(id, res.body);
          result = { id, outcome: "fetched", body: res.body };
          done = true;
          continue;
        }
        if (res.status === 404) {
          blocked = 0;
          result = { id, outcome: "notfound", body: null };
          done = true;
          continue;
        }
        if (res.status === 403 || res.status === 429) {
          blocked++;
          lastBlockStatus = res.status;
          result = { id, outcome: "failed", body: null, note: `HTTP ${res.status}` };
          if (blocked >= blockLimit) throw new BlockedError(blocked, lastBlockStatus);
          done = true; // do not retry a refusal; move on and let the counter decide
          continue;
        }
        result = { id, outcome: "failed", body: null, note: `HTTP ${res.status}` };
      }
      if (attempt < maxRetries) await sleep(2000 * 2 ** attempt);
    }

    emit(result, i);
    if (i < ids.length - 1) await sleep(minDelayMs + random() * (maxDelayMs - minDelayMs));
  }
  return results;
}
