import { CLOSE, PING, PONG, type ChatMsg, type ClientMsg, type ErrorCode, type RoomView, type ServerMsg } from "@cricket/shared";
import type { RoomLink } from "./types";

type Ended = Exclude<RoomLink["ended"], null>;
export type ErrorListener = (code: ErrorCode, name?: string) => void;

export interface Snapshot {
  status: RoomLink["status"];
  ended: Ended | null;
  room: RoomView | null;
  chat: ChatMsg[];
  clockOffset: number;
}

/** What the connection needs from a socket. */
export interface Transport {
  send(data: string): void;
  close(): void;
}

export interface TransportEvents {
  open(): void;
  message(data: string): void;
  close(code: number): void;
}

export type Dial = (url: string, events: TransportEvents) => Transport;

/** Wait before each retry; the last delay repeats. */
export const RETRY_MS = [500, 1000, 2000, 4000, 5000];
export const PING_MS = 25_000;
export const PONG_MS = 4_000;
/** Failed tries before a room that was never reached is given up on. */
export const GIVE_UP_AFTER = 5;
const CHAT_KEEP = 100;

const ENDED_BY_CODE: Partial<Record<number, Ended>> = {
  [CLOSE.replaced]: "replaced",
  [CLOSE.left]: "left",
  [CLOSE.full]: "full",
  [CLOSE.noRoom]: "no-room",
  [CLOSE.expired]: "expired",
};

export interface ConnectionOptions {
  /** The WebSocket address, or null when there is no server. */
  url: string | null;
  /** Sent first on every connection. Read at each connect, so a new name is used. */
  hello: () => ClientMsg;
  dial: Dial;
  /** Injectable for tests; the server's clock is compared against this. */
  now?: () => number;
}

/**
 * One phone's connection to a room. Keeps the latest room and chat, reconnects with back-off,
 * and pings the server to notice a dead connection. Framework-free, so it can be tested directly.
 */
export class RoomConnection {
  private snap: Snapshot = { status: "connecting", ended: null, room: null, chat: [], clockOffset: 0 };
  private readonly listeners = new Set<() => void>();
  private readonly errorListeners = new Set<ErrorListener>();
  private started = false;
  private transport: Transport | null = null;
  /** Bumped whenever a transport is replaced, so events from an old socket are ignored. */
  private generation = 0;
  /** Handshake sent on the current transport. */
  private live = false;
  private everConnected = false;
  private failures = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private pongTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly url: string | null;
  private readonly hello: () => ClientMsg;
  private readonly dial: Dial;
  private readonly now: () => number;

  constructor(options: ConnectionOptions) {
    this.url = options.url;
    this.hello = options.hello;
    this.dial = options.dial;
    this.now = options.now ?? (() => Date.now());
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  readonly getSnapshot = (): Snapshot => this.snap;

  readonly onError = (listener: ErrorListener): (() => void) => {
    this.errorListeners.add(listener);
    return () => { this.errorListeners.delete(listener); };
  };

  /** Returns false, and sends nothing, when the room isn't connected. */
  readonly send = (msg: ClientMsg): boolean => {
    if (!this.transport || !this.live) return false;
    this.transport.send(JSON.stringify(msg));
    return true;
  };

  /** Connects on the next tick, so a StrictMode start-stop-start opens one socket. */
  start(): void {
    if (this.started || this.snap.ended) return;
    this.started = true;
    if (this.url === null) {
      this.finish("unreachable");
      return;
    }
    this.schedule(0);
  }

  stop(): void {
    this.started = false;
    this.clearTimer();
    this.detach();
  }

  /** Called when the network or page comes back: reconnects now, or checks that the connection still works. */
  wake(): void {
    if (!this.started) return;
    if (this.live) {
      this.ping();
      return;
    }
    this.detach();
    this.schedule(0);
  }

  private set(patch: Partial<Snapshot>): void {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((listener) => listener());
  }

  private schedule(ms: number): void {
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.connect();
    }, ms);
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private connect(): void {
    if (!this.started || this.transport || this.url === null) return;
    const gen = ++this.generation;
    const events: TransportEvents = {
      open: () => { if (gen === this.generation) this.handleOpen(); },
      message: (data) => { if (gen === this.generation) this.handleMessage(data); },
      close: (code) => { if (gen === this.generation) this.handleClose(code); },
    };
    try {
      this.transport = this.dial(this.url, events);
    } catch {
      this.retry();
    }
  }

  private handleOpen(): void {
    this.live = true;
    this.transport?.send(JSON.stringify(this.hello()));
    this.startPing();
  }

  private handleMessage(raw: string): void {
    if (raw === PONG) {
      this.clearPong();
      return;
    }
    const msg = parseServer(raw);
    if (!msg) return;
    if (msg.t === "room") {
      this.everConnected = true;
      this.failures = 0;
      this.set({
        status: "open",
        room: msg.room,
        clockOffset: msg.now - this.now(),
        chat: msg.chat ? mergeChat(this.snap.chat, msg.chat) : this.snap.chat,
      });
    } else if (msg.t === "chat") {
      this.set({ chat: mergeChat(this.snap.chat, [msg.msg]) });
    } else {
      this.errorListeners.forEach((listener) => listener(msg.code, msg.name));
    }
  }

  private handleClose(code: number): void {
    this.transport = null;
    this.live = false;
    this.stopPing();
    const ended = ENDED_BY_CODE[code];
    if (ended) this.finish(ended);
    else this.retry();
  }

  private retry(): void {
    if (!this.started) return;
    this.failures += 1;
    if (!this.everConnected && this.failures >= GIVE_UP_AFTER) {
      this.finish("unreachable");
      return;
    }
    this.set({ status: this.everConnected ? "reconnecting" : "connecting" });
    this.schedule(RETRY_MS[Math.min(this.failures - 1, RETRY_MS.length - 1)]!);
  }

  private finish(ended: Ended): void {
    this.started = false;
    this.clearTimer();
    this.detach();
    this.set({ status: "closed", ended });
  }

  /** Drops the current socket, if any, and ignores anything more it says. */
  private detach(): void {
    this.generation += 1;
    const old = this.transport;
    this.transport = null;
    this.live = false;
    this.stopPing();
    old?.close();
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => this.ping(), PING_MS);
  }

  /** Asks the server for a sign of life, and reconnects if none comes. */
  private ping(): void {
    // One check at a time: a second must not postpone the first one's time limit.
    if (!this.transport || !this.live || this.pongTimer !== null) return;
    this.transport.send(PING);
    this.pongTimer = setTimeout(() => {
      this.pongTimer = null;
      this.detach();
      this.retry();
    }, PONG_MS);
  }

  private clearPong(): void {
    if (this.pongTimer !== null) clearTimeout(this.pongTimer);
    this.pongTimer = null;
  }

  private stopPing(): void {
    if (this.pingTimer !== null) clearInterval(this.pingTimer);
    this.pingTimer = null;
    this.clearPong();
  }
}

function parseServer(raw: string): ServerMsg | null {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || !("t" in value)) return null;
  return value.t === "room" || value.t === "chat" || value.t === "error" ? (value as ServerMsg) : null;
}

/** Appends new messages, skipping ids already held, and keeps the newest CHAT_KEEP. */
function mergeChat(held: ChatMsg[], incoming: ChatMsg[]): ChatMsg[] {
  const seen = new Set<string>();
  const out: ChatMsg[] = [];
  for (const m of [...held, ...incoming]) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    out.push(m);
  }
  return out.slice(-CHAT_KEEP);
}
