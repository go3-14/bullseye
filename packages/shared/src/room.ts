import {
  CricketStat,
  ChatMsg,
  ErrorCode,
  GRACE_MS,
  IDLE_MS,
  LATE_MS,
  MAX_NAME,
  MAX_PICKS,
  MAX_PLAYERS,
  MAX_TARGET,
  PickView,
  Phase,
  PlayerView,
  ResultView,
  ROUND_CHOICES,
  RoomView,
  RoundView,
  Settings,
  TIMERS,
  DEFAULT_SETTINGS,
} from "./protocol";

export interface Ctx {
  now: number;
  id: () => string;
}

/** A cricketer's figure as the server looked it up. Stored with each pick, so later data changes never alter it. */
export interface Figure {
  name: string;
  total: number;
  parts: [number, number, number];
  src: string;
  asof: string | null;
}

interface PlayerRec {
  id: string;
  token: string;
  name: string;
  status: PlayerView["status"];
  droppedAt: number | null;
  wins: number;
}

interface RoundRec {
  no: number;
  stat: CricketStat;
  target: number;
  deadline: number | null;
  order: string[];
  picks: Record<string, Figure[]>;
  results: ResultView[] | null;
}

/** The whole room. Plain JSON data, so it can be saved and restored as it is. */
export interface RoomState {
  code: string;
  gameId: string;
  host: string;
  phase: Phase;
  settings: Settings;
  /** In join order. */
  players: PlayerRec[];
  roundsStarted: number;
  round: RoundRec | null;
  used: Record<CricketStat, string[]>;
  /** The last 50 messages. */
  chat: ChatMsg[];
  lastActive: number;
}

const HOST_ONLY = new Set(["settings", "begin", "start", "endRound", "next", "rematch"]);
const CLIENT_TYPES = new Set([
  "rename", "settings", "begin", "start", "pick", "unpick", "endRound", "next", "rematch", "leave",
]);
const MAX_CHAT_KEPT = 50;

export function createRoom(code: string, ctx: Ctx): RoomState {
  return {
    code,
    gameId: ctx.id(),
    host: "",
    phase: "lobby",
    settings: { ...DEFAULT_SETTINGS },
    players: [],
    roundsStarted: 0,
    round: null,
    used: { runs: [], wickets: [] },
    chat: [],
    lastActive: ctx.now,
  };
}

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

/** Collapses whitespace, removes other control characters, trims and cuts to MAX_NAME characters. */
function cleanName(raw: string): string {
  const collapsed = raw.replace(/\s+/g, " ").replace(/\p{Cc}/gu, "").trim();
  return Array.from(collapsed).slice(0, MAX_NAME).join("").trim();
}

function uniqueName(s: RoomState, base: string, selfId: string): string {
  const taken = (n: string) =>
    s.players.some((p) => p.id !== selfId && p.name.toLowerCase() === n.toLowerCase());
  if (!taken(base)) return base;
  for (let n = 2; ; n++) {
    const suffix = ` ${n}`;
    const stem = Array.from(base).slice(0, MAX_NAME - suffix.length).join("").trimEnd();
    const candidate = stem + suffix;
    if (!taken(candidate)) return candidate;
  }
}

function findPlayer(s: RoomState, pid: string): PlayerRec | undefined {
  return s.players.find((p) => p.id === pid);
}

function removePlayer(s: RoomState, pid: string): void {
  const i = s.players.findIndex((p) => p.id === pid);
  if (i >= 0) s.players.splice(i, 1);
}

/** Hands the host role to the earliest joined player who is on, when the host is away or gone. */
function ensureHost(s: RoomState): void {
  const current = findPlayer(s, s.host);
  if (current && current.status !== "away") return;
  const next = s.players.find((p) => p.status === "on");
  if (next) {
    s.host = next.id;
  } else if (!current) {
    s.host = "";
  }
}

function roundOrderLive(s: RoomState, r: RoundRec): string[] {
  return r.order.filter((id) => findPlayer(s, id)?.status !== "away");
}

/** Ends picking once every player still in the round has full slots. */
function maybeReveal(s: RoomState): boolean {
  const r = s.round;
  if (s.phase !== "picking" || !r) return false;
  const live = roundOrderLive(s, r);
  if (live.length === 0) return false;
  const full = live.every((id) => (r.picks[id]?.length ?? 0) >= s.settings.picks);
  if (!full) return false;
  reveal(s);
  return true;
}

function reveal(s: RoomState): void {
  const r = s.round;
  if (!r) return;
  s.phase = "reveal";
  const rows = r.order.map((id) => {
    const picks = r.picks[id] ?? [];
    const total = picks.reduce((sum, f) => sum + f.total, 0);
    const diff = total - r.target;
    return { pid: id, total, diff, dist: Math.abs(diff), has: picks.length > 0 };
  });
  // Stable sort: players with picks first, closest first, then join order.
  rows.sort((a, b) => (a.has === b.has ? a.dist - b.dist : a.has ? -1 : 1));
  const withPicks = rows.filter((row) => row.has);
  const best = withPicks.length > 0 ? withPicks[0].dist : null;
  const winners = new Set(
    best === null ? [] : withPicks.filter((row) => row.dist === best).map((row) => row.pid),
  );
  for (const p of s.players) {
    if (winners.has(p.id)) p.wins += 1;
  }
  r.results = rows.map((row) => ({ pid: row.pid, total: row.total, diff: row.diff, win: winners.has(row.pid) }));
}

function parseSettings(x: Record<string, unknown>): Settings | null {
  const { picks, timer, rounds } = x;
  if (typeof picks !== "number" || !Number.isInteger(picks) || picks < 1 || picks > MAX_PICKS) return null;
  if (!(TIMERS as readonly unknown[]).includes(timer)) return null;
  if (!(ROUND_CHOICES as readonly unknown[]).includes(rounds)) return null;
  return {
    picks,
    timer: timer as Settings["timer"],
    rounds: rounds as Settings["rounds"],
  };
}

export function join(
  s: RoomState,
  hello: { token: string; name: string },
  ctx: Ctx,
): { pid: string } | { error: ErrorCode } {
  if (typeof hello.token !== "string" || hello.token.length < 16 || hello.token.length > 64) {
    return { error: "bad-message" };
  }
  const existing = s.players.find((p) => p.token === hello.token);
  if (existing) {
    existing.status = "on";
    existing.droppedAt = null;
    s.lastActive = ctx.now;
    ensureHost(s);
    return { pid: existing.id };
  }
  if (s.players.length >= MAX_PLAYERS) return { error: "room-full" };
  if (typeof hello.name !== "string") return { error: "bad-message" };
  const name = cleanName(hello.name);
  if (name === "") return { error: "bad-name" };

  const pid = ctx.id();
  s.players.push({
    id: pid,
    token: hello.token,
    name: uniqueName(s, name, pid),
    status: "on",
    droppedAt: null,
    wins: 0,
  });
  s.lastActive = ctx.now;
  ensureHost(s);
  return { pid };
}

export function disconnect(s: RoomState, pid: string, ctx: Ctx): void {
  const p = findPlayer(s, pid);
  if (!p || p.status !== "on") return;
  p.status = "dropped";
  p.droppedAt = ctx.now;
}

function rematchRoom(s: RoomState, ctx: Ctx): void {
  s.players = s.players.filter((p) => p.status !== "away");
  for (const p of s.players) p.wins = 0;
  s.phase = "lobby";
  s.used = { runs: [], wickets: [] };
  s.round = null;
  s.roundsStarted = 0;
  s.gameId = ctx.id();
  ensureHost(s);
}

function startRound(s: RoomState, stat: CricketStat, target: number, ctx: Ctx): void {
  const order = s.players.filter((p) => p.status !== "away").map((p) => p.id);
  const picks: Record<string, Figure[]> = {};
  for (const id of order) picks[id] = [];
  s.roundsStarted += 1;
  s.round = {
    no: s.roundsStarted,
    stat,
    target,
    deadline: s.settings.timer === null ? null : ctx.now + s.settings.timer * 1000,
    order,
    picks,
    results: null,
  };
  s.phase = "picking";
}

export function act(
  s: RoomState,
  pid: string,
  msg: unknown,
  ctx: Ctx,
  figure?: Figure | null,
): ErrorCode | null {
  if (!isObj(msg) || typeof msg.t !== "string" || !CLIENT_TYPES.has(msg.t)) return "bad-message";
  const player = findPlayer(s, pid);
  if (!player) return "unknown-player";
  s.lastActive = ctx.now;

  const t = msg.t;
  if (HOST_ONLY.has(t) && pid !== s.host) return "not-host";

  switch (t) {
    case "rename": {
      if (typeof msg.name !== "string") return "bad-message";
      const name = cleanName(msg.name);
      if (name === "") return "bad-name";
      player.name = uniqueName(s, name, pid);
      return null;
    }

    case "settings": {
      if (s.phase !== "lobby") return "wrong-phase";
      if (!isObj(msg.settings)) return "bad-message";
      const settings = parseSettings(msg.settings);
      if (!settings) return "bad-settings";
      s.settings = settings;
      return null;
    }

    case "begin": {
      if (s.phase !== "lobby") return "wrong-phase";
      if (s.players.filter((p) => p.status === "on").length < 2) return "need-players";
      s.phase = "setup";
      s.gameId = ctx.id();
      s.used = { runs: [], wickets: [] };
      s.roundsStarted = 0;
      s.round = null;
      for (const p of s.players) p.wins = 0;
      return null;
    }

    case "start": {
      if (s.phase !== "setup") return "wrong-phase";
      if (msg.stat !== "runs" && msg.stat !== "wickets") return "bad-message";
      const target = msg.target;
      if (typeof target !== "number" || !Number.isInteger(target) || target < 1 || target > MAX_TARGET) {
        return "bad-target";
      }
      startRound(s, msg.stat, target, ctx);
      return null;
    }

    case "pick": {
      if (typeof msg.name !== "string") return "bad-message";
      const r = s.round;
      if (s.phase !== "picking" || !r) return "wrong-phase";
      if (!r.order.includes(pid)) return "not-in-round";
      if (r.deadline !== null && ctx.now > r.deadline + LATE_MS) return "too-late";
      if (!figure) return "unknown-player";
      const key = figure.name.toLowerCase();
      const inUse = [
        ...s.used[r.stat],
        ...Object.values(r.picks).flat().map((f) => f.name),
      ].some((n) => n.toLowerCase() === key);
      if (inUse) return "taken";
      const mine = r.picks[pid] ?? [];
      if (mine.length >= s.settings.picks) return "slots-full";
      r.picks[pid] = [
        ...mine,
        {
          name: figure.name,
          total: figure.total,
          parts: [figure.parts[0], figure.parts[1], figure.parts[2]],
          src: figure.src,
          asof: figure.asof,
        },
      ];
      maybeReveal(s);
      return null;
    }

    case "unpick": {
      if (typeof msg.name !== "string") return "bad-message";
      if (s.phase !== "picking" || !s.round) return "wrong-phase";
      const r = s.round;
      if (!r.order.includes(pid)) return "not-in-round";
      const key = msg.name.toLowerCase();
      const mine = r.picks[pid] ?? [];
      const i = mine.findIndex((f) => f.name.toLowerCase() === key);
      if (i >= 0) r.picks[pid] = mine.filter((_, j) => j !== i);
      return null;
    }

    case "endRound": {
      if (s.phase !== "picking") return "wrong-phase";
      reveal(s);
      return null;
    }

    case "next": {
      if (s.phase !== "reveal" || !s.round) return "wrong-phase";
      const r = s.round;
      for (const f of Object.values(r.picks).flat()) s.used[r.stat].push(f.name);
      if (r.no === s.settings.rounds) {
        s.phase = "over";
      } else {
        // The finished round stays until the next one starts, so screens know which number comes next.
        s.phase = "setup";
      }
      return null;
    }

    case "rematch": {
      if (s.phase !== "over") return "wrong-phase";
      rematchRoom(s, ctx);
      return null;
    }

    case "leave": {
      // Only the lobby forgets a player: a winner who leaves the final screen is still the winner.
      if (s.phase === "lobby") {
        removePlayer(s, pid);
      } else {
        player.status = "away";
        player.droppedAt = null;
      }
      ensureHost(s);
      maybeReveal(s);
      return null;
    }

    default:
      return "bad-message";
  }
}

export function addChat(s: RoomState, pid: string, text: string, masked: string, ctx: Ctx): ChatMsg {
  const p = findPlayer(s, pid);
  const msg: ChatMsg = {
    id: ctx.id(),
    pid,
    name: p?.name ?? "",
    text,
    masked,
    at: ctx.now,
  };
  s.chat.push(msg);
  if (s.chat.length > MAX_CHAT_KEPT) s.chat.splice(0, s.chat.length - MAX_CHAT_KEPT);
  if (p) s.lastActive = ctx.now;
  return msg;
}

export function tick(s: RoomState, ctx: Ctx): boolean {
  let changed = false;
  for (const p of [...s.players]) {
    if (p.status !== "dropped" || p.droppedAt === null || ctx.now - p.droppedAt < GRACE_MS) continue;
    changed = true;
    if (s.phase === "lobby") {
      removePlayer(s, p.id);
    } else {
      p.status = "away";
      p.droppedAt = null;
    }
  }
  if (changed) ensureHost(s);

  const r = s.round;
  if (s.phase === "picking" && r && r.deadline !== null && ctx.now >= r.deadline + LATE_MS) {
    reveal(s);
    return true;
  }
  if (maybeReveal(s)) changed = true;
  return changed;
}

/** When tick next has something to do: a grace expiry, a pick deadline, or idle deletion. */
export function nextWake(s: RoomState): number | null {
  let next: number = s.lastActive + IDLE_MS;
  for (const p of s.players) {
    if (p.status === "dropped" && p.droppedAt !== null) {
      next = Math.min(next, p.droppedAt + GRACE_MS);
    }
  }
  if (s.phase === "picking" && s.round && s.round.deadline !== null) {
    next = Math.min(next, s.round.deadline + LATE_MS);
  }
  return next;
}

export function isExpired(s: RoomState, now: number): boolean {
  return now - s.lastActive >= IDLE_MS;
}

export function view(s: RoomState, pid: string): RoomView {
  const revealed = s.phase === "reveal" || s.phase === "over";
  const players: PlayerView[] = s.players.map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    wins: p.wins,
  }));

  let round: RoundView | null = null;
  const r = s.round;
  if (r) {
    const picks: Record<string, PickView[]> = {};
    for (const id of r.order) {
      picks[id] = (r.picks[id] ?? []).map((f): PickView =>
        revealed
          ? { name: f.name, total: f.total, parts: [f.parts[0], f.parts[1], f.parts[2]], src: f.src, asof: f.asof }
          : { name: f.name },
      );
    }
    round = {
      no: r.no,
      stat: r.stat,
      target: r.target,
      deadline: r.deadline,
      order: [...r.order],
      picks,
      ...(revealed && r.results ? { results: r.results.map((x) => ({ ...x })) } : {}),
    };
  }

  let winners: string[] = [];
  if (s.phase === "over") {
    const most = Math.max(0, ...s.players.map((p) => p.wins));
    if (most > 0) winners = s.players.filter((p) => p.wins === most).map((p) => p.id);
  }

  return {
    code: s.code,
    gameId: s.gameId,
    you: pid,
    host: s.host,
    phase: s.phase,
    settings: { ...s.settings },
    players,
    round,
    used: { runs: [...s.used.runs], wickets: [...s.used.wickets] },
    winners,
  };
}
