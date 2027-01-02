/**
 * Messages between a phone and the room server, and the limits both sides share.
 * The server sends the whole room (`RoomView`) after every change, so a phone that reconnects needs nothing else.
 */
export type CricketStat = "runs" | "wickets";

export const MAX_PLAYERS = 8;
export const MAX_NAME = 20;
export const MAX_CHAT = 200;
/** How long a dropped player keeps their place before the room carries on without them. */
export const GRACE_MS = 45_000;
/** A room with no activity for this long is deleted. */
export const IDLE_MS = 24 * 60 * 60 * 1000;
/** How long after the deadline the server still waits, to allow for slow connections. */
export const LATE_MS = 500;
export const TIMERS = [60, 90, 120, null] as const;
export const ROUND_CHOICES = [1, 3, 5, 10] as const;
export const MAX_PICKS = 5;
export const MAX_TARGET = 99_999_999;
/** No characters that look alike (0/O, 1/I/L). */
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;
export const EMOJIS = ["😂", "🔥", "💀", "🤡", "👏", "😭", "🐐", "🫡"] as const;
export const TAUNTS = [
  "Is that your best?", "My nan picks better", "Who?!", "Bold. Wrong, but bold.",
  "Stick to gully cricket", "That's going for six", "Plumb. Walk off.", "Enjoy second place",
] as const;

export interface Settings {
  /** Picks per player each round, 1 to MAX_PICKS. */
  picks: number;
  /** Seconds to pick, or null for no limit. */
  timer: (typeof TIMERS)[number];
  rounds: (typeof ROUND_CHOICES)[number];
}
export const DEFAULT_SETTINGS: Settings = { picks: 3, timer: 60, rounds: 3 };

/** lobby: waiting to start. setup: host chooses the next target. over: all rounds played. */
export type Phase = "lobby" | "setup" | "picking" | "reveal" | "over";

export type ClientMsg =
  /** First message on every connection. `token` is the device's secret; the same token gets its old place back. */
  | { t: "hello"; token: string; name: string }
  | { t: "rename"; name: string }
  /** Host only, in lobby. */
  | { t: "settings"; settings: Settings }
  /** Host only, in lobby with 2+ connected players: lobby -> setup. */
  | { t: "begin" }
  /** Host only, in setup: setup -> picking. */
  | { t: "start"; stat: CricketStat; target: number }
  | { t: "pick"; name: string }
  | { t: "unpick"; name: string }
  /** Host only, in picking: end the round now. */
  | { t: "endRound" }
  /** Host only. reveal -> setup, or reveal -> over after the last round. */
  | { t: "next" }
  /** Host only, in over: back to the lobby with scores cleared. */
  | { t: "rematch" }
  | { t: "chat"; text: string }
  /** Leave for good (closing the page is only a disconnect). */
  | { t: "leave" };

export interface PlayerView {
  id: string;
  name: string;
  /** on: connected. dropped: within the grace time. away: gone, and the room carries on. */
  status: "on" | "dropped" | "away";
  wins: number;
}

export interface PickView {
  name: string;
  /** Only once revealed. */
  total?: number;
  parts?: [number, number, number];
  src?: string;
  asof?: string | null;
}

export interface ResultView {
  pid: string;
  total: number;
  /** total - target. */
  diff: number;
  win: boolean;
}

export interface RoundView {
  no: number;
  stat: CricketStat;
  target: number;
  /** Server time (ms) when picking ends, or null for no limit. */
  deadline: number | null;
  /** Players in this round; anyone who joins later plays from the next one. */
  order: string[];
  picks: Record<string, PickView[]>;
  /** Closest first. Only once revealed. */
  results?: ResultView[];
}

export interface RoomView {
  code: string;
  /** Changes with every new game in the room (a rematch gets a new one). */
  gameId: string;
  you: string;
  host: string;
  phase: Phase;
  settings: Settings;
  players: PlayerView[];
  round: RoundView | null;
  /** Names already used in earlier rounds, per statistic: each can be picked once per statistic in a game. */
  used: Record<CricketStat, string[]>;
  /** Ids with the most round wins. Only when phase is "over". Empty if nobody won a round. */
  winners: string[];
}

export interface ChatMsg {
  id: string;
  pid: string;
  name: string;
  /** As typed. */
  text: string;
  /** With swearing starred out; the same as `text` when there is none. */
  masked: string;
  at: number;
}

export type ErrorCode =
  | "bad-message" | "room-full" | "no-room" | "not-host" | "wrong-phase" | "need-players"
  | "bad-settings" | "bad-target" | "bad-name"
  | "taken" | "unknown-player" | "slots-full" | "too-late" | "not-in-round" | "players-unavailable"
  | "chat-link" | "chat-slur" | "chat-too-fast" | "chat-too-long";

export type ServerMsg =
  /** `now` is the server's clock, so phones can count down correctly. `chat` only on the reply to hello. */
  | { t: "room"; now: number; room: RoomView; chat?: ChatMsg[] }
  | { t: "chat"; msg: ChatMsg }
  /** `name` is the cricketer concerned, when the error is about a pick. */
  | { t: "error"; code: ErrorCode; name?: string };

/** WebSocket close codes the phone must not reconnect after. */
export const CLOSE = { replaced: 4001, left: 4002, full: 4003, noRoom: 4004, expired: 4005 } as const;

/** Text frames answered without waking the server. */
export const PING = "ping";
export const PONG = "pong";
