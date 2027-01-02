import { describe, expect, it } from "vitest";
import { CLOSE, MAX_PLAYERS, type RoomView } from "@cricket/shared";
import { Client, createRoom, sleep, token } from "./helpers";

/** Two players in a lobby: host first. */
async function lobby(): Promise<{ code: string; host: Client; guest: Client; hostId: string; guestId: string }> {
  const code = await createRoom();
  const host = await Client.open(code);
  const h = await host.hello(token("host"), "Ana");
  const guest = await Client.open(code);
  const g = await guest.hello(token("guest"), "Ben");
  await host.room((r) => r.players.length === 2);
  return { code, host, guest, hostId: h.pid, guestId: g.pid };
}

describe("a game over the sockets", () => {
  it("plays a one-round game from lobby to over", async () => {
    const { host, guest, hostId, guestId } = await lobby();
    expect(host.last().host).toBe(hostId);
    expect(guest.last().host).toBe(hostId);

    host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 1 } });
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");

    host.send({ t: "start", stat: "runs", target: 16000 });
    await host.room((r) => r.phase === "picking");

    host.send({ t: "pick", name: "Sachin Tendulkar" });
    guest.send({ t: "pick", name: "Rahul Dravid" });
    const revealed = await host.room((r) => r.phase === "reveal");
    expect(revealed.round?.results?.[0]).toMatchObject({ pid: hostId, total: 15921, diff: -79, win: true });
    expect(revealed.round?.results?.[1]).toMatchObject({ pid: guestId, total: 13288, win: false });

    host.send({ t: "next" });
    const over = await host.room((r) => r.phase === "over");
    expect(over.winners).toEqual([hostId]);
    expect(over.players.find((p) => p.id === hostId)?.wins).toBe(1);
  });

  it("marks a player who leaves after the game as away, not removed", async () => {
    const { host, guest, guestId } = await lobby();
    host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 1 } });
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");
    host.send({ t: "start", stat: "runs", target: 16000 });
    await host.room((r) => r.phase === "picking");
    host.send({ t: "pick", name: "Sachin Tendulkar" });
    guest.send({ t: "pick", name: "Rahul Dravid" });
    await host.room((r) => r.phase === "reveal");
    host.send({ t: "next" });
    await host.room((r) => r.phase === "over");

    guest.send({ t: "leave" });
    expect(await guest.closeWith()).toMatchObject({ code: CLOSE.left });
    const view = await host.room((r) => r.players.find((p) => p.id === guestId)?.status === "away");
    expect(view.players).toHaveLength(2);
  });

  it("hides totals and tokens while picking, and shows them once revealed", async () => {
    const { host, guest } = await lobby();
    host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 1 } });
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");
    host.send({ t: "start", stat: "runs", target: 16000 });
    await host.room((r) => r.phase === "picking");

    const from = host.mark();
    host.send({ t: "pick", name: "Sachin Tendulkar" });
    await host.room((r) => (r.round?.picks[r.you]?.length ?? 0) === 1, from);
    const during = host.raw.slice(from).join("\n") + guest.raw.join("\n");
    expect(during).not.toContain('"total"');
    expect(during).not.toContain('"parts"');
    expect(during).not.toContain("token-");

    guest.send({ t: "pick", name: "Rahul Dravid" });
    await host.room((r) => r.phase === "reveal");
    expect(JSON.stringify(host.last())).toContain('"total":15921');
  });

  it("lets only one of two simultaneous picks of the same name win", async () => {
    const { host, guest } = await lobby();
    host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 1 } });
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");
    host.send({ t: "start", stat: "runs", target: 10000 });
    await host.room((r) => r.phase === "picking");

    const hostFrom = host.mark();
    const guestFrom = guest.mark();
    host.send({ t: "pick", name: "Virat Kohli" });
    guest.send({ t: "pick", name: "Virat Kohli" });
    const hostErr = await host.waitFor((m) => m.t === "error", hostFrom).catch(() => null);
    const guestErr = await guest.waitFor((m) => m.t === "error", guestFrom).catch(() => null);
    const errors = [hostErr, guestErr].filter((m) => m !== null);
    expect(errors).toEqual([{ t: "error", code: "taken", name: "Virat Kohli" }]);
  });

  it("refuses a pick of an unknown cricketer, and a second pick when slots are full", async () => {
    const { host } = await lobby();
    host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 1 } });
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");
    host.send({ t: "start", stat: "runs", target: 10000 });
    await host.room((r) => r.phase === "picking");

    let from = host.mark();
    host.send({ t: "pick", name: "Nobody Known" });
    expect(await host.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "unknown-player", name: "Nobody Known" });

    from = host.mark();
    host.send({ t: "pick", name: "Kapil Dev" });
    await host.room((r) => (r.round?.picks[r.you]?.length ?? 0) === 1, from);
    from = host.mark();
    host.send({ t: "pick", name: "Ravi Ashwin" });
    expect(await host.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "slots-full", name: "Ravi Ashwin" });
  });

  it("refuses host-only messages from a guest", async () => {
    const { guest } = await lobby();
    const from = guest.mark();
    guest.send({ t: "begin" });
    expect(await guest.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "not-host" });
  });

  it("returns a reconnecting player to the same place with the same token", async () => {
    const { code, host, hostId } = await lobby();
    const tok = token("host");
    host.ws.close(1000, "bye");
    await sleep(50);

    const again = await Client.open(code);
    const back = await again.hello(tok, "Ana");
    expect(back.pid).toBe(hostId);
    const view = await again.room((r) => r.players.find((p) => p.id === hostId)?.status === "on");
    expect(view.players).toHaveLength(2);
  });

  it("replaces an older socket with the same token without dropping the player", async () => {
    const { code, hostId } = await lobby();
    const first = await Client.open(code);
    await first.hello(token("host"), "Ana");
    const second = await Client.open(code);
    await second.hello(token("host"), "Ana");

    expect(await first.closeWith()).toMatchObject({ code: CLOSE.replaced });
    await sleep(50);
    const view = second.last();
    expect(view.players.find((p) => p.id === hostId)?.status).toBe("on");
  });

  it("refuses a ninth player", async () => {
    const code = await createRoom();
    const clients: Client[] = [];
    for (let i = 0; i < MAX_PLAYERS; i++) {
      const c = await Client.open(code);
      await c.hello(token(`p${i}`), `Player ${i}`);
      clients.push(c);
    }
    const ninth = await Client.open(code);
    const from = ninth.mark();
    ninth.send({ t: "hello", token: token("p8"), name: "Late" });
    expect(await ninth.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "room-full" });
    expect(await ninth.closeWith()).toMatchObject({ code: CLOSE.full });
    expect(clients[0]!.last().players).toHaveLength(MAX_PLAYERS);
  });

  it("removes a player who leaves the lobby and closes their socket", async () => {
    const { guest, host, guestId } = await lobby();
    guest.send({ t: "leave" });
    expect(await guest.closeWith()).toMatchObject({ code: CLOSE.left });
    const view: RoomView = await host.room((r) => !r.players.some((p) => p.id === guestId));
    expect(view.players).toHaveLength(1);
  });

  it("gives each player their own view with their own id", async () => {
    const { host, guest, hostId, guestId } = await lobby();
    expect(host.last().you).toBe(hostId);
    expect(guest.last().you).toBe(guestId);
  });
});
