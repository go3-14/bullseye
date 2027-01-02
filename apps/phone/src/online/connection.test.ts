import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CLOSE, DEFAULT_SETTINGS, PING, type ChatMsg, type ClientMsg, type RoomView, type ServerMsg } from "@cricket/shared";
import { GIVE_UP_AFTER, PING_MS, PONG_MS, RoomConnection, type Transport, type TransportEvents } from "./connection";

class FakeTransport implements Transport {
  sent: string[] = [];
  closed = false;
  constructor(readonly events: TransportEvents) {}
  send(data: string): void { this.sent.push(data); }
  close(): void { this.closed = true; }
}

const HELLO: ClientMsg = { t: "hello", token: "a".repeat(32), name: "Gully 1" };

let sockets: FakeTransport[];
let clock: number;

function room(overrides: Partial<RoomView> = {}): RoomView {
  return {
    code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "lobby", settings: DEFAULT_SETTINGS,
    players: [], round: null, used: { runs: [], wickets: [] }, winners: [], ...overrides,
  };
}

function chat(id: string): ChatMsg {
  return { id, pid: "p1", name: "Gully 1", text: id, masked: id, at: 0 };
}

function make(overrides: { url?: string | null } = {}) {
  const conn = new RoomConnection({
    url: overrides.url === undefined ? "ws://test/rooms/ABCDE/ws" : overrides.url,
    hello: () => HELLO,
    dial: (_url, events) => {
      const t = new FakeTransport(events);
      sockets.push(t);
      return t;
    },
    now: () => clock,
  });
  return conn;
}

/** Sends a server message into the most recent socket. */
function serve(msg: ServerMsg | string, index = sockets.length - 1): void {
  const text = typeof msg === "string" ? msg : JSON.stringify(msg);
  sockets[index]!.events.message(text);
}

/** Starts the connection and lets its first socket open and be welcomed with a room. */
function connectAndWelcome(conn: RoomConnection, view: RoomView = room()): void {
  conn.start();
  vi.advanceTimersByTime(0);
  sockets[sockets.length - 1]!.events.open();
  serve({ t: "room", now: clock, room: view });
}

beforeEach(() => {
  vi.useFakeTimers();
  sockets = [];
  clock = 1_000;
});

afterEach(() => {
  vi.useRealTimers();
});

it("opens one socket, and sends hello first when it opens", () => {
  const conn = make();
  conn.start();
  vi.advanceTimersByTime(0);
  expect(sockets).toHaveLength(1);
  expect(sockets[0]!.sent).toHaveLength(0);
  sockets[0]!.events.open();
  expect(sockets[0]!.sent[0]).toBe(JSON.stringify(HELLO));
});

it("opens one socket for a StrictMode start, stop, start", () => {
  const conn = make();
  conn.start();
  conn.stop();
  conn.start();
  vi.advanceTimersByTime(0);
  expect(sockets).toHaveLength(1);
});

it("keeps the room and works out the clock offset from the server's time", () => {
  const conn = make();
  connectAndWelcome(conn, room({ phase: "setup" }));
  const snap = conn.getSnapshot();
  expect(snap.status).toBe("open");
  expect(snap.room?.phase).toBe("setup");
  expect(snap.clockOffset).toBe(0);

  clock = 400;
  serve({ t: "room", now: 1_000, room: room() });
  expect(conn.getSnapshot().clockOffset).toBe(600);
});

it("appends chat, skips repeated ids and keeps the newest 100", () => {
  const conn = make();
  const history = Array.from({ length: 60 }, (_, i) => chat(`old${i}`));
  conn.start();
  vi.advanceTimersByTime(0);
  sockets[0]!.events.open();
  serve({ t: "room", now: clock, room: room(), chat: history });
  serve({ t: "room", now: clock, room: room(), chat: history });
  expect(conn.getSnapshot().chat).toHaveLength(60);

  for (let i = 0; i < 70; i++) serve({ t: "chat", msg: chat(`new${i}`) });
  serve({ t: "chat", msg: chat("new5") });
  const ids = conn.getSnapshot().chat.map((m) => m.id);
  expect(ids).toHaveLength(100);
  expect(ids[ids.length - 1]).toBe("new69");
  expect(ids.filter((id) => id === "new5")).toHaveLength(1);
});

it("reports server errors to every listener until it unsubscribes", () => {
  const conn = make();
  connectAndWelcome(conn);
  const first: string[] = [];
  const second: string[] = [];
  const stop = conn.onError((code, name) => first.push(`${code}:${name ?? ""}`));
  conn.onError((code) => second.push(code));
  serve({ t: "error", code: "taken", name: "Sachin Tendulkar" });
  stop();
  serve({ t: "error", code: "not-host" });
  expect(first).toEqual(["taken:Sachin Tendulkar"]);
  expect(second).toEqual(["taken", "not-host"]);
});

it("ignores frames it can't read", () => {
  const conn = make();
  connectAndWelcome(conn);
  const before = conn.getSnapshot();
  serve("not json");
  serve("{}");
  serve('{"t":"mystery"}');
  expect(conn.getSnapshot()).toBe(before);
});

it("reconnects after 0.5, 1, 2, 4 then 5 seconds, once a room has been reached", () => {
  const conn = make();
  connectAndWelcome(conn);
  sockets[0]!.events.close(1006);
  expect(conn.getSnapshot().status).toBe("reconnecting");

  const gaps = [500, 1000, 2000, 4000, 5000, 5000];
  for (const gap of gaps) {
    const before = sockets.length;
    vi.advanceTimersByTime(gap - 1);
    expect(sockets.length).toBe(before);
    vi.advanceTimersByTime(1);
    expect(sockets.length).toBe(before + 1);
    sockets[sockets.length - 1]!.events.close(1006);
  }
  expect(conn.getSnapshot().ended).toBeNull();
});

it("gives up as unreachable after five failed tries when no room was ever reached", () => {
  const conn = make();
  conn.start();
  vi.advanceTimersByTime(0);
  for (let i = 0; i < GIVE_UP_AFTER; i++) {
    sockets[sockets.length - 1]!.events.close(1006);
    vi.advanceTimersByTime(5_000);
  }
  expect(conn.getSnapshot()).toMatchObject({ status: "closed", ended: "unreachable" });
  expect(sockets).toHaveLength(GIVE_UP_AFTER);
});

it("stops on the close codes the server uses to end a visit", () => {
  const cases: [number, string][] = [
    [CLOSE.replaced, "replaced"], [CLOSE.left, "left"], [CLOSE.full, "full"],
    [CLOSE.noRoom, "no-room"], [CLOSE.expired, "expired"],
  ];
  for (const [code, ended] of cases) {
    sockets = [];
    const conn = make();
    connectAndWelcome(conn);
    sockets[0]!.events.close(code);
    vi.advanceTimersByTime(60_000);
    expect(conn.getSnapshot()).toMatchObject({ status: "closed", ended });
    expect(sockets).toHaveLength(1);
  }
});

it("reconnects at once when woken, instead of waiting out the delay", () => {
  const conn = make();
  connectAndWelcome(conn);
  sockets[0]!.events.close(1006);
  conn.wake();
  vi.advanceTimersByTime(0);
  expect(sockets).toHaveLength(2);
});

it("does not open a second socket when woken while one is already live", () => {
  const conn = make();
  connectAndWelcome(conn);
  conn.wake();
  vi.advanceTimersByTime(0);
  expect(sockets).toHaveLength(1);
  expect(sockets[0]!.closed).toBe(false);
});

it("ignores events from a socket it has replaced", () => {
  const conn = make();
  conn.start();
  vi.advanceTimersByTime(0);
  conn.wake();
  vi.advanceTimersByTime(0);
  expect(sockets).toHaveLength(2);
  expect(sockets[0]!.closed).toBe(true);

  sockets[0]!.events.open();
  sockets[0]!.events.close(1006);
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(2);
  expect(sockets[1]!.sent).toHaveLength(0);
});

it("pings every 25 seconds while open", () => {
  const conn = make();
  connectAndWelcome(conn);
  vi.advanceTimersByTime(PING_MS);
  expect(sockets[0]!.sent).toContain(PING);
});

it("answers a missed pong by reconnecting", () => {
  const conn = make();
  connectAndWelcome(conn);
  vi.advanceTimersByTime(PING_MS + PONG_MS);
  expect(sockets[0]!.closed).toBe(true);
  expect(conn.getSnapshot().status).toBe("reconnecting");
  vi.advanceTimersByTime(500);
  expect(sockets).toHaveLength(2);
});

it("keeps the connection when the pong arrives in time", () => {
  const conn = make();
  connectAndWelcome(conn);
  vi.advanceTimersByTime(PING_MS);
  serve("pong");
  vi.advanceTimersByTime(PONG_MS * 3);
  expect(sockets).toHaveLength(1);
  expect(sockets[0]!.closed).toBe(false);
});

it("drops sends while not open and reports them as not sent", () => {
  const conn = make();
  conn.start();
  vi.advanceTimersByTime(0);
  expect(conn.send({ t: "begin" })).toBe(false);
  sockets[0]!.events.open();
  expect(conn.send({ t: "begin" })).toBe(true);
  expect(sockets[0]!.sent.at(-1)).toBe(JSON.stringify({ t: "begin" }));
});

it("stops everything when stopped, and does not reconnect", () => {
  const conn = make();
  connectAndWelcome(conn);
  conn.stop();
  vi.advanceTimersByTime(60_000);
  expect(sockets).toHaveLength(1);
  expect(sockets[0]!.closed).toBe(true);
});

it("ends as unreachable at once when there is no server", () => {
  const conn = make({ url: null });
  conn.start();
  expect(conn.getSnapshot()).toMatchObject({ status: "closed", ended: "unreachable" });
  expect(sockets).toHaveLength(0);
});

it("tells subscribers about each change", () => {
  const conn = make();
  let calls = 0;
  const unsubscribe = conn.subscribe(() => { calls += 1; });
  connectAndWelcome(conn);
  expect(calls).toBeGreaterThan(0);
  const seen = calls;
  unsubscribe();
  serve({ t: "chat", msg: chat("x") });
  expect(calls).toBe(seen);
});

it("checks an open connection when the phone wakes, and reconnects if it is dead", () => {
  const conn = make();
  connectAndWelcome(conn);
  conn.wake();
  conn.wake();
  expect(sockets[0]!.sent.filter((m) => m === PING)).toHaveLength(1);
  vi.advanceTimersByTime(PONG_MS);
  expect(conn.getSnapshot().status).toBe("reconnecting");
  expect(sockets[0]!.closed).toBe(true);
  vi.advanceTimersByTime(500);
  expect(sockets).toHaveLength(2);
});

it("stays on the same connection when it answers after a wake", () => {
  const conn = make();
  connectAndWelcome(conn);
  conn.wake();
  serve("pong");
  vi.advanceTimersByTime(PONG_MS * 2);
  expect(sockets).toHaveLength(1);
  expect(conn.getSnapshot().status).toBe("open");
});
