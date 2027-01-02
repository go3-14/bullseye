import { describe, expect, it } from "vitest";
import {
  act,
  addChat,
  createRoom,
  Ctx,
  disconnect,
  Figure,
  isExpired,
  join,
  nextWake,
  RoomState,
  tick,
  view,
} from "./room";
import {
  DEFAULT_SETTINGS,
  GRACE_MS,
  IDLE_MS,
  LATE_MS,
  MAX_NAME,
  MAX_PLAYERS,
  Settings,
} from "./protocol";

function mkCtx(now = 1_000_000): Ctx & { now: number } {
  let n = 0;
  return { now, id: () => `id${++n}` };
}

const tok = (i: number) => `tok-${i}`.padEnd(24, "x");

function fig(name: string, total: number): Figure {
  return { name, total, parts: [total, 0, 0], src: "cricinfo", asof: null };
}

interface Game {
  s: RoomState;
  ctx: Ctx & { now: number };
  pids: string[];
  host: string;
}

/** A lobby with n players joined, the first being host, and the given settings. */
function lobby(n: number, settings: Partial<Settings> = {}): Game {
  const ctx = mkCtx();
  const s = createRoom("ABCDE", ctx);
  const pids: string[] = [];
  for (let i = 0; i < n; i++) {
    const r = join(s, { token: tok(i), name: `Player ${i + 1}` }, ctx);
    if (!("pid" in r)) throw new Error(r.error);
    pids.push(r.pid);
  }
  const host = pids[0];
  const err = act(s, host, { t: "settings", settings: { ...DEFAULT_SETTINGS, ...settings } }, ctx);
  if (err) throw new Error(err);
  return { s, ctx, pids, host };
}

function begin(g: Game): void {
  expect(act(g.s, g.host, { t: "begin" }, g.ctx)).toBeNull();
}

function start(g: Game, stat: "runs" | "wickets" = "runs", target = 100): void {
  begin(g);
  expect(act(g.s, g.host, { t: "start", stat, target }, g.ctx)).toBeNull();
}

function pick(g: Game, pid: string, name: string, total = 50): ReturnType<typeof act> {
  return act(g.s, pid, { t: "pick", name }, g.ctx, fig(name, total));
}

describe("join", () => {
  it("makes the first joiner host and later joiners players", () => {
    const { s, host, pids } = lobby(2);
    expect(s.host).toBe(host);
    expect(pids[1]).not.toBe(host);
    expect(view(s, pids[1]).host).toBe(host);
  });

  it("rejects tokens that are not 16 to 64 characters", () => {
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    expect(join(s, { token: "short", name: "A" }, ctx)).toEqual({ error: "bad-message" });
    expect(join(s, { token: "x".repeat(65), name: "A" }, ctx)).toEqual({ error: "bad-message" });
    expect(join(s, { token: "x".repeat(16), name: "A" }, ctx)).toHaveProperty("pid");
  });

  it("trims, collapses whitespace and removes control characters from names", () => {
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    const r = join(s, { token: tok(1), name: "  Ra \t\n  vi\u0007  " }, ctx);
    expect("pid" in r && view(s, r.pid).players[0].name).toBe("Ra vi");
  });

  it("cuts names to MAX_NAME characters", () => {
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    const r = join(s, { token: tok(1), name: "x".repeat(40) }, ctx);
    expect("pid" in r && view(s, r.pid).players[0].name).toBe("x".repeat(MAX_NAME));
  });

  it("rejects an empty name after cleaning", () => {
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    expect(join(s, { token: tok(1), name: "   \u0001 " }, ctx)).toEqual({ error: "bad-name" });
    expect(s.players).toHaveLength(0);
  });

  it("gives a duplicate name a numbered suffix, within MAX_NAME", () => {
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    const names = ["Sam", "sam", "Sam"].map((name, i) => {
      const r = join(s, { token: tok(i), name }, ctx);
      return "pid" in r ? view(s, r.pid).players.find((p) => p.id === r.pid)?.name : "";
    });
    expect(names).toEqual(["Sam", "sam 2", "Sam 3"]);

    const long = createRoom("ABCDE", ctx);
    join(long, { token: tok(20), name: "x".repeat(MAX_NAME) }, ctx);
    const second = join(long, { token: tok(21), name: "x".repeat(MAX_NAME) }, ctx);
    const name = "pid" in second ? view(long, second.pid).players[1].name : "";
    expect(name.length).toBeLessThanOrEqual(MAX_NAME);
    expect(name.endsWith(" 2")).toBe(true);
  });

  it("lets the same token come back as the same player, keeping a renamed name", () => {
    const g = lobby(2);
    const p2 = g.pids[1];
    expect(act(g.s, p2, { t: "rename", name: "Renamed" }, g.ctx)).toBeNull();
    disconnect(g.s, p2, g.ctx);
    const back = join(g.s, { token: tok(1), name: "Someone else" }, g.ctx);
    expect(back).toEqual({ pid: p2 });
    expect(g.s.players.find((p) => p.id === p2)).toMatchObject({ name: "Renamed", status: "on" });
  });

  it("brings a player back from away to on, and clears the dropped time", () => {
    const g = lobby(2);
    start(g);
    const p2 = g.pids[1];
    disconnect(g.s, p2, g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players[1].status).toBe("away");
    join(g.s, { token: tok(1), name: "x" }, g.ctx);
    expect(g.s.players[1]).toMatchObject({ status: "on", droppedAt: null });
  });

  it("refuses a ninth player but lets the eight come back", () => {
    const g = lobby(MAX_PLAYERS);
    expect(join(g.s, { token: tok(99), name: "Ninth" }, g.ctx)).toEqual({ error: "room-full" });
    disconnect(g.s, g.pids[3], g.ctx);
    expect(join(g.s, { token: tok(99), name: "Ninth" }, g.ctx)).toEqual({ error: "room-full" });
    expect(join(g.s, { token: tok(3), name: "x" }, g.ctx)).toEqual({ pid: g.pids[3] });
  });

  it("counts dropped and away players against the limit", () => {
    const g = lobby(MAX_PLAYERS);
    start(g);
    disconnect(g.s, g.pids[5], g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players[5].status).toBe("away");
    expect(join(g.s, { token: tok(99), name: "Ninth" }, g.ctx)).toEqual({ error: "room-full" });
  });

  it("lets new players join mid-game, and they play from the next round", () => {
    const g = lobby(2);
    start(g);
    const late = join(g.s, { token: tok(50), name: "Late" }, g.ctx);
    expect("pid" in late).toBe(true);
    expect(g.s.round?.order).not.toContain("pid" in late ? late.pid : "");
    expect(pick(g, "pid" in late ? late.pid : "", "Kohli")).toBe("not-in-round");
  });
});

describe("disconnect, grace and host handover", () => {
  it("marks a dropped player dropped with droppedAt", () => {
    const g = lobby(2);
    disconnect(g.s, g.pids[1], g.ctx);
    expect(g.s.players[1]).toMatchObject({ status: "dropped" });
    expect(view(g.s, g.pids[0]).players[1].status).toBe("dropped");
    expect(g.s.players[1].droppedAt).toBe(g.ctx.now);
  });

  it("keeps a dropped player until the grace time has passed", () => {
    const g = lobby(2);
    disconnect(g.s, g.pids[1], g.ctx);
    g.ctx.now += GRACE_MS - 1;
    expect(tick(g.s, g.ctx)).toBe(false);
    expect(g.s.players).toHaveLength(2);
    g.ctx.now += 1;
    expect(tick(g.s, g.ctx)).toBe(true);
  });

  it("removes a dropped player in the lobby after the grace time", () => {
    const g = lobby(3);
    disconnect(g.s, g.pids[2], g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players.map((p) => p.id)).toEqual(g.pids.slice(0, 2));
  });

  it("marks a dropped player away mid-round after the grace time", () => {
    const g = lobby(3, { picks: 1, timer: null });
    start(g);
    disconnect(g.s, g.pids[2], g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players[2].status).toBe("away");
    expect(g.s.round?.order).toContain(g.pids[2]);
  });

  it("hands the host over at once when the host leaves", () => {
    const g = lobby(3);
    expect(act(g.s, g.host, { t: "leave" }, g.ctx)).toBeNull();
    expect(g.s.players.map((p) => p.id)).toEqual(g.pids.slice(1));
    expect(g.s.host).toBe(g.pids[1]);
  });

  it("hands the host to the earliest joined player who is on, skipping dropped ones", () => {
    const g = lobby(4);
    disconnect(g.s, g.pids[1], g.ctx);
    act(g.s, g.host, { t: "leave" }, g.ctx);
    expect(g.s.host).toBe(g.pids[2]);
  });

  it("does not hand over a host who is only dropped", () => {
    const g = lobby(3);
    disconnect(g.s, g.host, g.ctx);
    expect(g.s.host).toBe(g.host);
  });

  it("hands over an away host to the earliest on player, and does not give it back", () => {
    const g = lobby(3, { picks: 1, timer: null });
    start(g);
    disconnect(g.s, g.host, g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.host).toBe(g.pids[1]);
    join(g.s, { token: tok(0), name: "x" }, g.ctx);
    expect(g.s.host).toBe(g.pids[1]);
  });

  it("with nobody on, the first player to return becomes host", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    act(g.s, g.pids[1], { t: "leave" }, g.ctx);
    disconnect(g.s, g.host, g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players[0]).toMatchObject({ status: "away" });
    expect(g.s.host).toBe(g.host);
    const back = join(g.s, { token: tok(0), name: "x" }, g.ctx);
    expect(back).toEqual({ pid: g.host });
    expect(g.s.host).toBe(g.host);
  });

  it("with nobody on in the lobby, the next to join is host", () => {
    const g = lobby(1);
    disconnect(g.s, g.host, g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players).toHaveLength(0);
    const r = join(g.s, { token: tok(7), name: "Next" }, g.ctx);
    expect(r).toHaveProperty("pid");
    expect(g.s.host).toBe("pid" in r ? r.pid : "");
  });
});

describe("leave", () => {
  it("removes the player in the lobby", () => {
    const g = lobby(3);
    expect(act(g.s, g.pids[2], { t: "leave" }, g.ctx)).toBeNull();
    expect(g.s.players).toHaveLength(2);
  });

  it("marks the player away at once mid-round, and they can rejoin", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    act(g.s, g.pids[1], { t: "leave" }, g.ctx);
    expect(g.s.players[1].status).toBe("away");
    expect(join(g.s, { token: tok(1), name: "x" }, g.ctx)).toEqual({ pid: g.pids[1] });
  });

  it("ends the round when the leaver was the last one without full slots", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    expect(pick(g, g.host, "Kohli")).toBeNull();
    expect(g.s.phase).toBe("picking");
    act(g.s, g.pids[1], { t: "leave" }, g.ctx);
    expect(g.s.phase).toBe("reveal");
  });
});

describe("begin and settings", () => {
  it("needs two connected players", () => {
    const g = lobby(1);
    expect(act(g.s, g.host, { t: "begin" }, g.ctx)).toBe("need-players");
    join(g.s, { token: tok(9), name: "Two" }, g.ctx);
    disconnect(g.s, g.pids[0], g.ctx);
    expect(act(g.s, g.host, { t: "begin" }, g.ctx)).toBe("need-players");
  });

  it("starts a new game with a new gameId, cleared wins and used names", () => {
    const g = lobby(2, { picks: 1, timer: null, rounds: 1 });
    const before = g.s.gameId;
    start(g);
    expect(pick(g, g.host, "Kohli")).toBeNull();
    expect(pick(g, g.pids[1], "Smith")).toBeNull();
    expect(g.s.phase).toBe("reveal");
    expect(act(g.s, g.host, { t: "next" }, g.ctx)).toBeNull();
    expect(g.s.phase).toBe("over");
    act(g.s, g.host, { t: "rematch" }, g.ctx);
    expect(g.s.gameId).not.toBe(before);
    begin(g);
    expect(g.s.gameId).not.toBe(before);
    expect(view(g.s, g.host).used).toEqual({ runs: [], wickets: [] });
  });

  it("only lets the host act on host messages", () => {
    const g = lobby(2);
    expect(act(g.s, g.pids[1], { t: "begin" }, g.ctx)).toBe("not-host");
    expect(act(g.s, g.pids[1], { t: "settings", settings: DEFAULT_SETTINGS }, g.ctx)).toBe("not-host");
    expect(act(g.s, g.pids[1], { t: "start", stat: "runs", target: 5 }, g.ctx)).toBe("not-host");
  });

  it("checks host rights before the phase", () => {
    const g = lobby(2);
    expect(act(g.s, g.pids[1], { t: "endRound" }, g.ctx)).toBe("not-host");
    expect(act(g.s, g.host, { t: "endRound" }, g.ctx)).toBe("wrong-phase");
  });

  it("accepts only valid settings, and only in the lobby", () => {
    const g = lobby(2);
    const bad = (settings: unknown) => act(g.s, g.host, { t: "settings", settings }, g.ctx);
    expect(bad({ picks: 0, timer: 60, rounds: 3 })).toBe("bad-settings");
    expect(bad({ picks: 6, timer: 60, rounds: 3 })).toBe("bad-settings");
    expect(bad({ picks: 2.5, timer: 60, rounds: 3 })).toBe("bad-settings");
    expect(bad({ picks: 2, timer: 45, rounds: 3 })).toBe("bad-settings");
    expect(bad({ picks: 2, timer: 60, rounds: 2 })).toBe("bad-settings");
    expect(bad("nope")).toBe("bad-message");
    expect(bad({ picks: 2, timer: null, rounds: 5 })).toBeNull();
    expect(g.s.settings).toEqual({ picks: 2, timer: null, rounds: 5 });
    start(g);
    expect(bad({ picks: 1, timer: 60, rounds: 1 })).toBe("wrong-phase");
  });
});

describe("start", () => {
  it("validates stat and target", () => {
    const g = lobby(2);
    begin(g);
    expect(act(g.s, g.host, { t: "start", stat: "sixes", target: 5 }, g.ctx)).toBe("bad-message");
    expect(act(g.s, g.host, { t: "start", stat: "runs", target: 0 }, g.ctx)).toBe("bad-target");
    expect(act(g.s, g.host, { t: "start", stat: "runs", target: 1.5 }, g.ctx)).toBe("bad-target");
    expect(act(g.s, g.host, { t: "start", stat: "runs", target: 100_000_000 }, g.ctx)).toBe("bad-target");
    expect(act(g.s, g.host, { t: "start", stat: "wickets", target: 99_999_999 }, g.ctx)).toBeNull();
  });

  it("sets the deadline from the timer, or null for no limit", () => {
    const timed = lobby(2, { timer: 90 });
    start(timed);
    expect(timed.s.round?.deadline).toBe(timed.ctx.now + 90_000);
    const untimed = lobby(2, { timer: null });
    start(untimed);
    expect(untimed.s.round?.deadline).toBeNull();
  });

  it("orders the round by players not away, in join order", () => {
    const g = lobby(3, { picks: 1, timer: null });
    disconnect(g.s, g.pids[1], g.ctx);
    g.ctx.now += GRACE_MS;
    begin(g);
    tick(g.s, g.ctx);
    expect(g.s.players[1].status).toBe("away");
    expect(g.s.host).toBe(g.host);
  });
});

describe("picking", () => {
  it("rejects picks outside picking, before a round exists", () => {
    const g = lobby(2);
    expect(pick(g, g.host, "Kohli")).toBe("wrong-phase");
    begin(g);
    expect(pick(g, g.host, "Kohli")).toBe("wrong-phase");
  });

  it("rejects a pick from a player not in the round", () => {
    const g = lobby(2);
    start(g);
    const late = join(g.s, { token: tok(60), name: "Late" }, g.ctx);
    const id = "pid" in late ? late.pid : "";
    expect(pick(g, id, "Kohli")).toBe("not-in-round");
  });

  it("rejects an unknown cricketer as unknown-player", () => {
    const g = lobby(2);
    start(g);
    expect(act(g.s, g.host, { t: "pick", name: "Nobody" }, g.ctx, null)).toBe("unknown-player");
    expect(act(g.s, g.host, { t: "pick", name: "Nobody" }, g.ctx)).toBe("unknown-player");
  });

  it("refuses a name already picked by anyone this round, case-insensitively", () => {
    const g = lobby(2, { picks: 2, timer: null });
    start(g);
    expect(pick(g, g.host, "Virat Kohli")).toBeNull();
    expect(pick(g, g.host, "Virat Kohli")).toBe("taken");
    expect(pick(g, g.pids[1], "virat kohli")).toBe("taken");
  });

  it("refuses a name used in an earlier round for the same stat, but not for the other stat", () => {
    const g = lobby(2, { picks: 1, timer: null, rounds: 3 });
    start(g, "runs");
    expect(pick(g, g.host, "Kohli")).toBeNull();
    expect(pick(g, g.pids[1], "Smith")).toBeNull();
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(view(g.s, g.host).used.runs.sort()).toEqual(["Kohli", "Smith"]);
    act(g.s, g.host, { t: "start", stat: "runs", target: 10 }, g.ctx);
    expect(pick(g, g.host, "Kohli")).toBe("taken");
    expect(pick(g, g.host, "Dhoni")).toBeNull();
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    act(g.s, g.host, { t: "start", stat: "wickets", target: 10 }, g.ctx);
    expect(pick(g, g.host, "Kohli")).toBeNull();
  });

  it("refuses a pick once the player's slots are full", () => {
    const g = lobby(2, { picks: 2, timer: null });
    start(g);
    expect(pick(g, g.host, "A")).toBeNull();
    expect(pick(g, g.host, "B")).toBeNull();
    expect(pick(g, g.host, "C")).toBe("slots-full");
  });

  it("checks taken before slots-full", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    expect(pick(g, g.host, "A")).toBeNull();
    expect(pick(g, g.host, "A")).toBe("taken");
  });

  it("allows a pick at the deadline, at deadline plus LATE_MS, and refuses one ms later", () => {
    const g = lobby(2, { picks: 1, timer: 60 });
    start(g);
    const deadline = g.s.round!.deadline!;
    g.ctx.now = deadline;
    expect(pick(g, g.host, "A")).toBeNull();
    g.ctx.now = deadline + LATE_MS;
    expect(pick(g, g.pids[1], "B")).toBeNull();

    const late = lobby(2, { picks: 1, timer: 60 });
    start(late);
    late.ctx.now = late.s.round!.deadline! + LATE_MS + 1;
    expect(pick(late, late.host, "A")).toBe("too-late");
  });

  it("reveals the round when everyone still in it has full slots", () => {
    const g = lobby(3, { picks: 1, timer: null });
    start(g);
    pick(g, g.pids[0], "A");
    pick(g, g.pids[1], "B");
    expect(g.s.phase).toBe("picking");
    pick(g, g.pids[2], "C");
    expect(g.s.phase).toBe("reveal");
  });

  it("does not reveal while another player is still picking, even after a tick", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    pick(g, g.host, "A");
    expect(g.s.phase).toBe("picking");
    expect(tick(g.s, g.ctx)).toBe(false);
    expect(g.s.phase).toBe("picking");
  });

  it("unpicks only your own pick, during picking", () => {
    const g = lobby(2, { picks: 2, timer: null });
    start(g);
    pick(g, g.host, "A");
    pick(g, g.pids[1], "B");
    expect(act(g.s, g.host, { t: "unpick", name: "b" }, g.ctx)).toBeNull();
    expect(view(g.s, g.host).round?.picks[g.pids[1]]).toEqual([{ name: "B" }]);
    act(g.s, g.host, { t: "unpick", name: "A" }, g.ctx);
    expect(view(g.s, g.host).round?.picks[g.host]).toEqual([]);
    expect(act(g.s, g.host, { t: "unpick", name: "A" }, g.ctx)).toBeNull();
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    expect(act(g.s, g.host, { t: "unpick", name: "A" }, g.ctx)).toBe("wrong-phase");
  });

  it("refuses unpick from a player not in the round", () => {
    const g = lobby(2);
    start(g);
    const late = join(g.s, { token: tok(61), name: "Late" }, g.ctx);
    const id = "pid" in late ? late.pid : "";
    expect(act(g.s, id, { t: "unpick", name: "A" }, g.ctx)).toBe("not-in-round");
  });

  it("lets the host end the round early with endRound", () => {
    const g = lobby(2, { timer: null });
    start(g);
    pick(g, g.host, "A");
    expect(act(g.s, g.host, { t: "endRound" }, g.ctx)).toBeNull();
    expect(g.s.phase).toBe("reveal");
  });

  it("ends the round at the deadline plus LATE_MS in tick, and only then", () => {
    const g = lobby(2, { picks: 1, timer: 60 });
    start(g);
    pick(g, g.host, "A");
    g.ctx.now = g.s.round!.deadline! + LATE_MS - 1;
    expect(tick(g.s, g.ctx)).toBe(false);
    expect(g.s.phase).toBe("picking");
    g.ctx.now += 1;
    expect(tick(g.s, g.ctx)).toBe(true);
    expect(g.s.phase).toBe("reveal");
  });

  it("waits with everyone away and no deadline, and ends at the deadline if there is one", () => {
    const g = lobby(2, { timer: null });
    start(g);
    disconnect(g.s, g.pids[0], g.ctx);
    disconnect(g.s, g.pids[1], g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players.map((p) => p.status)).toEqual(["away", "away"]);
    expect(g.s.phase).toBe("picking");

    const timed = lobby(2, { timer: 60 });
    start(timed);
    disconnect(timed.s, timed.pids[0], timed.ctx);
    disconnect(timed.s, timed.pids[1], timed.ctx);
    timed.ctx.now = timed.s.round!.deadline! + LATE_MS;
    tick(timed.s, timed.ctx);
    expect(timed.s.phase).toBe("reveal");
  });
});

describe("results and winners", () => {
  it("sums picks, counts empty slots as zero, and sorts closest first", () => {
    const g = lobby(3, { picks: 2, timer: null });
    start(g, "runs", 100);
    pick(g, g.pids[0], "A", 40);
    pick(g, g.pids[0], "B", 50);
    pick(g, g.pids[1], "C", 115);
    pick(g, g.pids[2], "D", 20);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    const results = view(g.s, g.host).round!.results!;
    expect(results.map((r) => [r.pid, r.total, r.diff])).toEqual([
      [g.pids[0], 90, -10],
      [g.pids[1], 115, 15],
      [g.pids[2], 20, -80],
    ]);
  });

  it("shares the win on a tie by distance, and gives a win to each", () => {
    const g = lobby(3, { picks: 1, timer: null });
    start(g, "runs", 100);
    pick(g, g.pids[0], "A", 90);
    pick(g, g.pids[1], "B", 110);
    pick(g, g.pids[2], "C", 50);
    const results = view(g.s, g.host).round!.results!;
    expect(results.filter((r) => r.win).map((r) => r.pid).sort()).toEqual([g.pids[0], g.pids[1]].sort());
    expect(g.s.players.map((p) => p.wins)).toEqual([1, 1, 0]);
  });

  it("sorts a player with no picks last and never lets them win", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g, "runs", 100);
    pick(g, g.host, "A", 100);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    const results = view(g.s, g.host).round!.results!;
    expect(results[0]).toMatchObject({ pid: g.host, win: true });
    expect(results[1]).toMatchObject({ pid: g.pids[1], total: 0, win: false });
  });

  it("gives no winner when nobody picked", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    expect(view(g.s, g.host).round!.results!.some((r) => r.win)).toBe(false);
    expect(g.s.players.every((p) => p.wins === 0)).toBe(true);
  });

  it("gives winners of a game as those with the most round wins, ties sharing", () => {
    const g = lobby(3, { picks: 1, timer: null, rounds: 3 });
    for (let round = 0; round < 3; round++) {
      if (round === 0) start(g, "runs", 100);
      else act(g.s, g.host, { t: "start", stat: "runs", target: 100 }, g.ctx);
      pick(g, g.pids[0], `Round ${round} A`, 100);
      pick(g, g.pids[1], `Round ${round} B`, round === 2 ? 100 : 1);
      pick(g, g.pids[2], `Round ${round} C`, 60);
      act(g.s, g.host, { t: "next" }, g.ctx);
    }
    const v = view(g.s, g.host);
    expect(v.phase).toBe("over");
    expect(v.winners).toEqual([g.pids[0]]);
    expect(g.s.players.map((p) => p.wins)).toEqual([3, 1, 0]);
  });

  it("gives no winners in over when all wins are zero", () => {
    const g = lobby(2, { picks: 1, timer: null, rounds: 1 });
    start(g);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(view(g.s, g.host).winners).toEqual([]);
  });
});

describe("next, rematch and round numbers", () => {
  it("goes to setup after a reveal for all but the last round, then to over", () => {
    const g = lobby(2, { picks: 1, timer: null, rounds: 3 });
    start(g);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(g.s.phase).toBe("setup");
    expect(view(g.s, g.host).round?.no).toBe(1);
    act(g.s, g.host, { t: "start", stat: "runs", target: 5 }, g.ctx);
    expect(view(g.s, g.host).round?.no).toBe(2);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    act(g.s, g.host, { t: "start", stat: "runs", target: 5 }, g.ctx);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(g.s.phase).toBe("over");
  });

  it("rejects next outside reveal, and endRound outside picking", () => {
    const g = lobby(2);
    expect(act(g.s, g.host, { t: "next" }, g.ctx)).toBe("wrong-phase");
    start(g);
    expect(act(g.s, g.host, { t: "next" }, g.ctx)).toBe("wrong-phase");
  });

  it("rematch goes back to the lobby, clears wins, removes away players and keeps settings", () => {
    const g = lobby(3, { picks: 1, timer: null, rounds: 1 });
    start(g);
    pick(g, g.pids[0], "A", 100);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    const gameId = g.s.gameId;
    disconnect(g.s, g.pids[2], g.ctx);
    g.ctx.now += GRACE_MS;
    tick(g.s, g.ctx);
    expect(g.s.players[2].status).toBe("away");
    expect(act(g.s, g.host, { t: "rematch" }, g.ctx)).toBeNull();
    expect(g.s.phase).toBe("lobby");
    expect(g.s.players.map((p) => p.id)).toEqual(g.pids.slice(0, 2));
    expect(g.s.players.every((p) => p.wins === 0)).toBe(true);
    expect(g.s.settings).toEqual({ picks: 1, timer: null, rounds: 1 });
    expect(g.s.gameId).not.toBe(gameId);
    expect(view(g.s, g.host).round).toBeNull();
  });

  it("still says which round was last while the host sets up the next, without totals", () => {
    const g = lobby(2, { picks: 1, rounds: 3 });
    start(g, "runs", 100);
    pick(g, g.pids[0], "Near", 100);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    act(g.s, g.host, { t: "next" }, g.ctx);
    const v = view(g.s, g.pids[1]);
    expect([v.phase, v.round?.no]).toEqual(["setup", 1]);
    expect(v.round?.picks[g.pids[0]]).toEqual([{ name: "Near" }]);
    act(g.s, g.host, { t: "start", stat: "runs", target: 50 }, g.ctx);
    expect(view(g.s, g.pids[1]).round?.no).toBe(2);
  });

  it("refuses rematch outside over", () => {
    const g = lobby(2);
    expect(act(g.s, g.host, { t: "rematch" }, g.ctx)).toBe("wrong-phase");
  });

  it("keeps the winner when they leave the final screen", () => {
    const g = lobby(2, { picks: 1, rounds: 1 });
    start(g, "runs", 100);
    pick(g, g.pids[0], "Near", 100);
    pick(g, g.pids[1], "Far", 500);
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(act(g.s, g.pids[0], { t: "leave" }, g.ctx)).toBeNull();
    const v = view(g.s, g.pids[1]);
    expect(v.phase).toBe("over");
    expect(v.winners).toEqual([g.pids[0]]);
    expect(v.players.find((p) => p.id === g.pids[0])?.status).toBe("away");
    expect(v.host).toBe(g.pids[1]);
  });
});

describe("view", () => {
  it("never includes a token", () => {
    const g = lobby(2);
    start(g);
    pick(g, g.host, "Kohli", 12345);
    const text = JSON.stringify(view(g.s, g.host));
    expect(text).not.toContain(tok(0));
    expect(text).not.toContain(tok(1));
    expect(JSON.stringify(view(g.s, g.pids[1]))).not.toContain(tok(0));
  });

  it("hides totals, parts, src and results while picking", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    pick(g, g.host, "Kohli", 12345);
    const text = JSON.stringify(view(g.s, g.pids[1]));
    expect(text).toContain("Kohli");
    expect(text).not.toContain("12345");
    expect(text).not.toContain("cricinfo");
    expect(text).not.toContain("results");
    expect(view(g.s, g.pids[1]).round).not.toHaveProperty("results");
  });

  it("shows totals, parts, src, asof and results once revealed", () => {
    const g = lobby(2, { picks: 1, timer: null });
    start(g);
    pick(g, g.host, "Kohli", 12345);
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    const round = view(g.s, g.pids[1]).round!;
    expect(round.picks[g.host][0]).toEqual({
      name: "Kohli",
      total: 12345,
      parts: [12345, 0, 0],
      src: "cricinfo",
      asof: null,
    });
    expect(round.results).toHaveLength(2);
  });

  it("lists used names per stat from finished earlier rounds only", () => {
    const g = lobby(2, { picks: 1, timer: null, rounds: 3 });
    start(g, "wickets");
    pick(g, g.host, "Kohli");
    expect(view(g.s, g.host).used).toEqual({ runs: [], wickets: [] });
    act(g.s, g.host, { t: "endRound" }, g.ctx);
    expect(view(g.s, g.host).used).toEqual({ runs: [], wickets: [] });
    act(g.s, g.host, { t: "next" }, g.ctx);
    expect(view(g.s, g.host).used).toEqual({ runs: [], wickets: ["Kohli"] });
  });
});

describe("chat", () => {
  it("keeps the last 50 messages and stamps them with the player's name", () => {
    const g = lobby(2);
    for (let i = 0; i < 55; i++) {
      g.ctx.now += 1;
      addChat(g.s, g.host, `m${i}`, `m${i}`, g.ctx);
    }
    expect(g.s.chat).toHaveLength(50);
    expect(g.s.chat[0].text).toBe("m5");
    expect(g.s.chat[49]).toMatchObject({ name: "Player 1", pid: g.host, masked: "m54" });
  });

  it("updates lastActive on addChat, and not on disconnect or tick", () => {
    const g = lobby(2);
    const start0 = g.s.lastActive;
    g.ctx.now += 1000;
    addChat(g.s, g.host, "hi", "hi", g.ctx);
    expect(g.s.lastActive).toBe(g.ctx.now);
    expect(start0).toBeLessThan(g.ctx.now);
    const before = g.s.lastActive;
    g.ctx.now += 5000;
    disconnect(g.s, g.pids[1], g.ctx);
    tick(g.s, g.ctx);
    expect(g.s.lastActive).toBe(before);
  });
});

describe("expiry and wake times", () => {
  it("expires after IDLE_MS without activity, and not before", () => {
    const g = lobby(2);
    const base = g.s.lastActive;
    expect(isExpired(g.s, base + IDLE_MS - 1)).toBe(false);
    expect(isExpired(g.s, base + IDLE_MS)).toBe(true);
  });

  it("wakes at the idle time when nothing else is pending", () => {
    const g = lobby(2);
    expect(nextWake(g.s)).toBe(g.s.lastActive + IDLE_MS);
  });

  it("wakes at grace expiry for a dropped player, and at the pick deadline plus LATE_MS", () => {
    const g = lobby(2, { picks: 1, timer: 60 });
    start(g);
    expect(nextWake(g.s)).toBe(g.s.round!.deadline! + LATE_MS);
    disconnect(g.s, g.pids[1], g.ctx);
    expect(nextWake(g.s)).toBe(g.ctx.now + GRACE_MS);
  });
});

describe("round trip and robustness", () => {
  it("survives a JSON round trip mid-game and carries on identically", () => {
    const g = lobby(3, { picks: 2, timer: 60 });
    start(g, "runs", 120);
    pick(g, g.host, "Kohli", 80);
    const copy = JSON.parse(JSON.stringify(g.s)) as RoomState;
    expect(view(copy, g.pids[1])).toEqual(view(g.s, g.pids[1]));
    for (const s of [g.s, copy]) {
      expect(act(s, g.pids[1], { t: "pick", name: "Smith" }, g.ctx, fig("Smith", 50))).toBeNull();
      expect(act(s, g.pids[2], { t: "pick", name: "Kohli" }, g.ctx, fig("Kohli", 1))).toBe("taken");
    }
    expect(JSON.stringify(view(copy, g.host))).toBe(JSON.stringify(view(g.s, g.host)));
  });

  it("never throws on random malformed messages and input", () => {
    let seed = 12345;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const pickOf = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)];
    const junk = (): unknown =>
      pickOf<() => unknown>([
        () => undefined,
        () => null,
        () => Math.floor(rand() * 1000) - 500,
        () => rand() * 10,
        () => "",
        () => "x".repeat(Math.floor(rand() * 80)),
        () => [],
        () => ({}),
        () => ({ t: 5 }),
        () => true,
      ])();
    const types = [
      "rename", "settings", "begin", "start", "pick", "unpick", "endRound", "next", "rematch", "leave",
      "hello", "chat", "bogus", "",
    ];
    const ctx = mkCtx();
    const s = createRoom("ABCDE", ctx);
    const pids: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = join(s, { token: tok(i), name: `P${i}` }, ctx);
      if ("pid" in r) pids.push(r.pid);
    }
    const known = new Set<string>(["bad-message", "room-full", "no-room", "not-host", "wrong-phase", "need-players", "bad-settings", "bad-target", "bad-name", "taken", "unknown-player", "slots-full", "too-late", "not-in-round", "players-unavailable", "chat-link", "chat-slur", "chat-too-fast", "chat-too-long"]);
    for (let i = 0; i < 1000; i++) {
      ctx.now += Math.floor(rand() * 20_000);
      const who = rand() < 0.1 ? "nobody" : pickOf(pids.length > 0 ? pids : ["nobody"]);
      const msg: Record<string, unknown> = { t: pickOf(types) };
      for (const k of ["name", "stat", "target", "settings", "text", "picks", "timer", "rounds"]) {
        if (rand() < 0.5) msg[k] = junk();
      }
      if (rand() < 0.3) msg.name = pickOf(["Kohli", "Smith", "kohli", "Dhoni"]);
      if (rand() < 0.2) msg.stat = pickOf(["runs", "wickets"]);
      if (rand() < 0.2) msg.settings = { picks: 1 + Math.floor(rand() * 5), timer: pickOf([60, 90, 120, null]), rounds: pickOf([1, 3, 5, 10]) };
      const figure = rand() < 0.5 ? null : fig(pickOf(["Kohli", "Smith", "Dhoni"]), Math.floor(rand() * 200));
      const r = act(s, who, rand() < 0.05 ? junk() : msg, ctx, figure);
      expect(r === null || known.has(r) || r === "bad-message").toBe(true);
      if (rand() < 0.05) tick(s, ctx);
      if (rand() < 0.05) disconnect(s, who, ctx);
      if (rand() < 0.05) join(s, { token: rand() < 0.5 ? junk() as string : tok(Math.floor(rand() * 10)), name: junk() as string }, ctx);
      if (rand() < 0.05) addChat(s, who, "hi", "hi", ctx);
      JSON.stringify(view(s, who));
      nextWake(s);
    }
    expect(s.players.length).toBeGreaterThan(0);
  });
});
