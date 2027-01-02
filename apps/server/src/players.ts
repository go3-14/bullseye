import { parsePlayers, type Cricketer, type CricketStat, type Figure, type PlayerDb } from "@cricket/shared";

const HOUR_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 8_000;

export class PlayersUnavailable extends Error {
  constructor() {
    super("players unavailable");
  }
}

interface Index {
  url: string;
  at: number;
  byName: Map<string, Cricketer>;
}

let index: Index | null = null;
let loading: Promise<Index> | null = null;

function normalise(name: string): string {
  return name.replace(/\s+/g, " ").trim().toLowerCase();
}

function isPlayersJson(v: unknown): v is Parameters<typeof parsePlayers>[0] {
  return typeof v === "object" && v !== null && Array.isArray((v as { players?: unknown }).players);
}

async function fetchIndex(url: string): Promise<Index> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(TIMEOUT_MS),
        cf: { cacheTtl: 3600, cacheEverything: true },
      });
      if (!res.ok) continue;
      const raw: unknown = await res.json();
      if (!isPlayersJson(raw)) continue;
      const db: PlayerDb = parsePlayers(raw);
      const byName = new Map<string, Cricketer>();
      for (const c of db.rows) if (!byName.has(c.lower)) byName.set(c.lower, c);
      return { url, at: Date.now(), byName };
    } catch {
      // retry once, then report unavailable
    }
  }
  throw new PlayersUnavailable();
}

/** Loads the player list once an hour per URL; concurrent callers share one fetch. */
async function current(url: string): Promise<Index> {
  if (index && index.url === url && Date.now() - index.at < HOUR_MS) return index;
  loading ??= fetchIndex(url)
    .then((i) => (index = i))
    .finally(() => {
      loading = null;
    });
  return loading;
}

/** Fetches the list ahead of a game start so the first pick is quick. */
export async function warmPlayers(url: string): Promise<void> {
  await current(url);
}

/** The cricketer with this name, or null. Throws PlayersUnavailable if the list cannot be loaded. */
export async function findCricketer(url: string, name: string): Promise<Cricketer | null> {
  const idx = await current(url);
  return idx.byName.get(normalise(name)) ?? null;
}

/** The figure a pick scores for this statistic, or null when the cricketer has none. */
export function figureFor(c: Cricketer | null, stat: CricketStat): Figure | null {
  const parts = c?.[stat];
  if (!c || !parts) return null;
  return {
    name: c.name,
    total: parts[0] + parts[1] + parts[2],
    parts: [parts[0], parts[1], parts[2]],
    src: c.src[stat],
    asof: c.asof,
  };
}
