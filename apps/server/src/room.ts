import { DurableObject } from "cloudflare:workers";
import {
  CLOSE,
  MAX_PLAYERS,
  PING,
  PONG,
  act,
  addChat,
  createRoom,
  disconnect,
  isExpired,
  join,
  nextWake,
  tick,
  view,
  type ChatMsg,
  type ClientMsg,
  type Ctx,
  type ErrorCode,
  type Phase,
  type RoomState,
  type ServerMsg,
} from "@cricket/shared";
import { screenChat, screenName } from "./chat";
import { figureFor, findCricketer, warmPlayers } from "./players";

const HELLO_MS = 10_000;
const PING_TIMEOUT_MS = 75_000;
const HOUR_MS = 60 * 60 * 1000;
const WAKE_MS = 60_000;
const MAX_FRAME_BYTES = 4096;
const MAX_FRAMES = 40;
const FRAME_WINDOW_MS = 10_000;
const MAX_CHATS = 5;
const CHAT_WINDOW_MS = 10_000;

/** Per-socket state, kept in the WebSocket attachment so it survives hibernation. */
interface Att {
  pid: string | null;
  connectedAt: number;
  /** Closed by the server for a reason that must not count as a disconnect. */
  quiet: boolean;
}

export interface RoomInfo {
  exists: boolean;
  players: number;
  full: boolean;
  phase: Phase | null;
}

function isAtt(v: unknown): v is Att {
  if (typeof v !== "object" || v === null) return false;
  const a = v as Partial<Att>;
  return (a.pid === null || typeof a.pid === "string") && typeof a.connectedAt === "number" && typeof a.quiet === "boolean";
}

function randomName(): string {
  const n = crypto.getRandomValues(new Uint32Array(1))[0]! % 10_000;
  return `Fan ${String(n).padStart(4, "0")}`;
}

/** The next multiple of `step` after `now`, so the alarm time only moves once per step. */
function nextGrid(now: number, step: number): number {
  return (Math.floor(now / step) + 1) * step;
}

function statusOf(s: RoomState, pid: string): string | undefined {
  return view(s, pid).players.find((p) => p.id === pid)?.status;
}

/** One room. The state is a single JSON value, rewritten only when an event changes it. */
export class Room extends DurableObject<Env> {
  private state: RoomState | null = null;
  private saved = "";
  private chatTimes = new Map<string, number[]>();
  private frameTimes = new WeakMap<WebSocket, number[]>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG));
    ctx.blockConcurrencyWhile(async () => {
      const stored = await ctx.storage.get<RoomState>("room");
      if (stored) {
        this.state = stored;
        this.saved = JSON.stringify(stored);
      }
    });
  }

  /** Called by the worker for POST /rooms. False if this code already has a room. */
  async create(code: string): Promise<boolean> {
    if (this.state) return false;
    this.state = createRoom(code, this.clock());
    await this.save();
    await this.schedule();
    return true;
  }

  /** Called by the worker for GET /rooms/:code. Reads only. */
  async info(): Promise<RoomInfo> {
    const s = this.state;
    if (!s) return { exists: false, players: 0, full: false, phase: null };
    const v = view(s, "");
    return { exists: true, players: v.players.length, full: v.players.length >= MAX_PLAYERS, phase: v.phase };
  }

  override async fetch(_req: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    const att: Att = { pid: null, connectedAt: Date.now(), quiet: false };
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment(att);
    if (!this.state) {
      this.closeQuiet(server, att, CLOSE.noRoom, "no room");
    } else {
      await this.schedule();
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    try {
      await this.receive(ws, message);
    } catch {
      this.fail(ws, "bad-message");
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    await this.gone(ws);
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, reason);
    } catch {
      // already closed
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.gone(ws);
    try {
      ws.close(1011, "error");
    } catch {
      // already closed
    }
  }

  async alarm(): Promise<void> {
    try {
      const s = this.state;
      if (!s) return;
      if (isExpired(s, Date.now())) {
        await this.expire();
        return;
      }
      let changed = tick(s, this.clock());
      const now = Date.now();
      for (const ws of this.sockets()) {
        const a = this.att(ws);
        if (!a.pid) {
          if (now - a.connectedAt >= HELLO_MS) this.closeQuiet(ws, a, 1008, "hello timeout");
          continue;
        }
        const seen = Math.max(a.connectedAt, this.pingAt(ws));
        if (now - seen >= PING_TIMEOUT_MS) {
          const pid = a.pid;
          this.closeQuiet(ws, a, 1001, "no reply");
          if (this.markGone(pid, ws)) changed = true;
        }
      }
      if (changed) {
        await this.save();
        this.broadcast();
      }
    } finally {
      await this.schedule();
    }
  }

  private clock(): Ctx {
    return { now: Date.now(), id: () => crypto.randomUUID() };
  }

  private sockets(): WebSocket[] {
    return this.ctx.getWebSockets();
  }

  private att(ws: WebSocket): Att {
    const a = ws.deserializeAttachment();
    return isAtt(a) ? a : { pid: null, connectedAt: 0, quiet: true };
  }

  private pingAt(ws: WebSocket): number {
    return this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
  }

  private closeQuiet(ws: WebSocket, a: Att, code: number, reason: string): void {
    ws.serializeAttachment({ ...a, quiet: true });
    try {
      ws.close(code, reason);
    } catch {
      // already closed
    }
  }

  private send(ws: WebSocket, msg: ServerMsg): void {
    try {
      ws.send(JSON.stringify(msg));
    } catch {
      // socket already closed
    }
  }

  private fail(ws: WebSocket, code: ErrorCode, name?: string): void {
    this.send(ws, name === undefined ? { t: "error", code } : { t: "error", code, name });
  }

  /** Writes the room if it changed since the last write. */
  private async save(): Promise<boolean> {
    const s = this.state;
    if (!s) return false;
    const json = JSON.stringify(s);
    if (json === this.saved) return false;
    await this.ctx.storage.put("room", s);
    this.saved = json;
    return true;
  }

  /** Sends each open socket its own view, except `except`. */
  private broadcast(except?: WebSocket): void {
    const s = this.state;
    if (!s) return;
    const now = Date.now();
    for (const ws of this.sockets()) {
      if (ws === except) continue;
      const a = this.att(ws);
      if (a.pid && !a.quiet) this.send(ws, { t: "room", now, room: view(s, a.pid) });
    }
  }

  private async commit(): Promise<void> {
    if (await this.save()) this.broadcast();
    await this.schedule();
  }

  /**
   * Sets the alarm for the next thing due. Round timers and hello timeouts are exact; the idle
   * check and the dead-phone check use whole-minute or whole-hour times, so the alarm is only
   * rewritten when it really moves.
   */
  private async schedule(): Promise<void> {
    if (!this.state) return;
    const now = Date.now();
    const sockets = this.sockets();
    let at = nextGrid(now, HOUR_MS);
    const exact = nextWake(this.state);
    if (exact !== null && exact < at) at = exact;
    if (sockets.length > 0) at = Math.min(at, nextGrid(now, WAKE_MS));
    for (const ws of sockets) {
      const a = this.att(ws);
      if (!a.pid) at = Math.min(at, a.connectedAt + HELLO_MS);
    }
    at = Math.max(at, now + 1);
    const current = await this.ctx.storage.getAlarm();
    if (current !== at) await this.ctx.storage.setAlarm(at);
  }

  private async expire(): Promise<void> {
    for (const ws of this.sockets()) {
      this.closeQuiet(ws, this.att(ws), CLOSE.expired, "expired");
    }
    this.state = null;
    this.saved = "";
    this.chatTimes.clear();
    await this.ctx.storage.deleteAll();
  }

  /** Marks a player away or dropped once none of their sockets is still live. True if the room changed. */
  private markGone(pid: string, except: WebSocket): boolean {
    const s = this.state;
    if (!s) return false;
    const live = this.sockets().some((o) => o !== except && this.att(o).pid === pid && !this.att(o).quiet);
    if (live || statusOf(s, pid) !== "on") return false;
    disconnect(s, pid, this.clock());
    return true;
  }

  private async gone(ws: WebSocket): Promise<void> {
    const a = this.att(ws);
    if (!a.pid || a.quiet) return;
    if (this.markGone(a.pid, ws)) await this.commit();
  }

  private async receive(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    // A replaced or left socket is closing; it must not act any more.
    if (this.att(ws).quiet) return;
    if (typeof message !== "string") return this.fail(ws, "bad-message");
    if (new TextEncoder().encode(message).byteLength > MAX_FRAME_BYTES) {
      ws.close(1009, "message too large");
      return;
    }
    const now = Date.now();
    const times = (this.frameTimes.get(ws) ?? []).filter((t) => now - t < FRAME_WINDOW_MS);
    times.push(now);
    this.frameTimes.set(ws, times);
    if (times.length > MAX_FRAMES) {
      ws.close(1008, "too many messages");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(message);
    } catch {
      return this.fail(ws, "bad-message");
    }
    if (typeof parsed !== "object" || parsed === null || typeof (parsed as { t?: unknown }).t !== "string") {
      return this.fail(ws, "bad-message");
    }
    const m = parsed as ClientMsg;
    const a = this.att(ws);
    if (!a.pid) return this.hello(ws, a, m);
    const pid = a.pid;

    switch (m.t) {
      case "hello":
        return this.fail(ws, "bad-message");
      case "chat":
        return this.chat(ws, pid, m.text);
      case "pick":
        return this.pick(ws, pid, m.name);
      case "start":
        try {
          await warmPlayers(this.env.PLAYERS_URL);
        } catch {
          return this.fail(ws, "players-unavailable");
        }
        return this.apply(ws, pid, m, null);
      case "rename":
        return this.apply(ws, pid, { t: "rename", name: screenName(m.name) ?? randomName() }, null);
      case "leave":
        return this.leave(ws, pid);
      default:
        return this.apply(ws, pid, m, null);
    }
  }

  private async hello(ws: WebSocket, a: Att, m: ClientMsg): Promise<void> {
    if (m.t !== "hello") {
      this.fail(ws, "bad-message");
      ws.close(1008, "hello first");
      return;
    }
    const s = this.state;
    if (!s) {
      this.closeQuiet(ws, a, CLOSE.noRoom, "no room");
      return;
    }
    const name = screenName(m.name) ?? randomName();
    const token = typeof m.token === "string" ? m.token : "";
    const r = join(s, { token, name }, this.clock());
    if ("error" in r) {
      this.fail(ws, r.error);
      if (r.error === "room-full") this.closeQuiet(ws, a, CLOSE.full, "room full");
      return;
    }
    const pid = r.pid;
    this.setAttachment(ws, { pid, connectedAt: a.connectedAt, quiet: false });
    for (const other of this.sockets()) {
      const o = this.att(other);
      if (other !== ws && o.pid === pid) this.closeQuiet(other, o, CLOSE.replaced, "replaced");
    }
    const changed = await this.save();
    this.send(ws, { t: "room", now: Date.now(), room: view(s, pid), chat: s.chat });
    if (changed) this.broadcast(ws);
    await this.schedule();
  }

  private setAttachment(ws: WebSocket, a: Att): void {
    ws.serializeAttachment(a);
  }

  private async pick(ws: WebSocket, pid: string, name: unknown): Promise<void> {
    if (typeof name !== "string") return this.fail(ws, "bad-message");
    let cricketer;
    try {
      cricketer = await findCricketer(this.env.PLAYERS_URL, name);
    } catch {
      return this.fail(ws, "players-unavailable", name);
    }
    const s = this.state;
    if (!s) return;
    // Synchronous from here to act, so the order of picks is decided in one place.
    const stat = view(s, pid).round?.stat ?? "runs";
    const figure = figureFor(cricketer, stat);
    return this.apply(ws, pid, { t: "pick", name }, figure);
  }

  private async chat(ws: WebSocket, pid: string, text: unknown): Promise<void> {
    const now = Date.now();
    const recent = (this.chatTimes.get(pid) ?? []).filter((t) => now - t < CHAT_WINDOW_MS);
    if (recent.length >= MAX_CHATS) {
      this.chatTimes.set(pid, recent);
      return this.fail(ws, "chat-too-fast");
    }
    recent.push(now);
    this.chatTimes.set(pid, recent);

    const screened = screenChat(text);
    if (!screened.ok) return this.fail(ws, screened.code);
    const s = this.state;
    if (!s) return;
    const msg: ChatMsg = addChat(s, pid, screened.text, screened.masked, this.clock());
    await this.save();
    for (const other of this.sockets()) {
      const a = this.att(other);
      if (a.pid && !a.quiet) this.send(other, { t: "chat", msg });
    }
    await this.schedule();
  }

  private async leave(ws: WebSocket, pid: string): Promise<void> {
    const s = this.state;
    if (!s) return;
    const err = act(s, pid, { t: "leave" }, this.clock(), null);
    if (err) return this.fail(ws, err);
    for (const other of this.sockets()) {
      const a = this.att(other);
      if (a.pid === pid) this.closeQuiet(other, a, CLOSE.left, "left");
    }
    await this.commit();
  }

  /** Runs one engine action. act is called synchronously, before any await. */
  private async apply(ws: WebSocket, pid: string, m: ClientMsg, figure: Parameters<typeof act>[4]): Promise<void> {
    const s = this.state;
    if (!s) return;
    const err = act(s, pid, m, this.clock(), figure);
    if (err) {
      const name = m.t === "pick" || m.t === "unpick" ? m.name : undefined;
      return this.fail(ws, err, name);
    }
    await this.commit();
  }
}
