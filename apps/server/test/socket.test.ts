import { describe, expect, it, vi } from "vitest";
import { env, evictDurableObject, runDurableObjectAlarm, runInDurableObject, SELF } from "cloudflare:test";
import { CLOSE, IDLE_MS, LATE_MS } from "@cricket/shared";
import { Client, createRoom, sleep, token } from "./helpers";

async function pickingRoom(): Promise<{ code: string; host: Client; guest: Client; hostId: string; guestId: string }> {
  const code = await createRoom();
  const host = await Client.open(code);
  const h = await host.hello(token("host"), "Ana");
  const guest = await Client.open(code);
  const g = await guest.hello(token("guest"), "Ben");
  host.send({ t: "settings", settings: { picks: 1, timer: null, rounds: 3 } });
  host.send({ t: "begin" });
  await host.room((r) => r.phase === "setup");
  host.send({ t: "start", stat: "runs", target: 16000 });
  await host.room((r) => r.phase === "picking");
  return { code, host, guest, hostId: h.pid, guestId: g.pid };
}

describe("frames from the internet", () => {
  it("answers malformed frames with bad-message and stays open", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    await c.hello(token("host"), "Ana");
    const junk = [
      "not json", "[]", "null", "42", "{}", '{"t":5}', '{"t":"nope"}', '{"t":"hello"}', '{"t":"pick"}',
      '{"t":"pick","name":5}', '{"t":"settings","settings":{"picks":"lots"}}', '{"t":"start","stat":"cats","target":"x"}',
      '{"t":"chat","text":5}', '{"t":"unpick"}', '{"__proto__":{"t":"begin"}}',
    ];
    for (const text of junk) {
      const from = c.mark();
      c.send(text);
      const err = await c.waitFor((m) => m.t === "error", from);
      expect(err.t).toBe("error");
    }
    const from = c.mark();
    c.ws.send(new Uint8Array([1, 2, 3]));
    expect(await c.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "bad-message" });

    const room = await c.room((r) => r.players.length === 1);
    expect(room.phase).toBe("lobby");
    c.send({ t: "rename", name: "Zed" });
    await c.room((r) => r.players[0]?.name === "Zed");
  });

  it("refuses anything but hello before the player is known", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    c.send({ t: "begin" });
    expect(await c.closeWith()).toMatchObject({ code: 1008 });
  });

  it("ignores frames from a socket that has been replaced", async () => {
    const code = await createRoom();
    const first = await Client.open(code);
    const { pid } = await first.hello(token("host"), "Ana");
    const second = await Client.open(code);
    await second.hello(token("host"), "Ana");
    expect(await first.closeWith()).toMatchObject({ code: CLOSE.replaced });

    first.send({ t: "rename", name: "Intruder" });
    await sleep(100);
    const view = second.last();
    expect(view.players.find((p) => p.id === pid)?.name).toBe("Ana");
    expect(second.raw.join("\n")).not.toContain("Intruder");
  });

  it("closes a socket that sends a frame over 4 KB", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    await c.hello(token("host"), "Ana");
    c.send({ t: "chat", text: "a".repeat(5000) });
    expect(await c.closeWith()).toMatchObject({ code: 1009 });
  });

  it("closes a socket that sends more than 40 frames in 10 seconds", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    await c.hello(token("host"), "Ana");
    for (let i = 0; i < 45; i++) c.send({ t: "rename", name: `N${i}` });
    expect(await c.closeWith()).toMatchObject({ code: 1008 });
  });

  it("screens chat: links are refused, ordinary messages reach everyone", async () => {
    const { host, guest } = await pickingRoom();
    let from = host.mark();
    host.send({ t: "chat", text: "look at https://example.com" });
    expect(await host.waitFor((m) => m.t === "error", from)).toEqual({ t: "error", code: "chat-link" });

    from = guest.mark();
    host.send({ t: "chat", text: "Bumrah bowls tonight" });
    const msg = await guest.waitFor((m) => m.t === "chat", from);
    expect(msg).toMatchObject({ t: "chat", msg: { text: "Bumrah bowls tonight", name: "Ana" } });
  });

  it("limits chat to five messages in ten seconds", async () => {
    const { host } = await pickingRoom();
    const from = host.mark();
    for (let i = 0; i < 6; i++) host.send({ t: "chat", text: `hello ${i}` });
    expect(await host.waitFor((m) => m.t === "error" && m.code === "chat-too-fast", from)).toEqual({
      t: "error", code: "chat-too-fast",
    });
  });

  it("refuses a slur in a name and gives a random name instead", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    const { room } = await c.hello(token("host"), "nigger");
    expect(room.players[0]!.name).not.toMatch(/nigger/i);
    expect(room.players[0]!.name).toMatch(/^Fan \d{4}$/);
  });
});

describe("state across evictions and alarms", () => {
  it("keeps a round going when the object is evicted mid-round", async () => {
    const { code, host, guest, hostId } = await pickingRoom();
    host.send({ t: "pick", name: "Sachin Tendulkar" });
    await host.room((r) => (r.round?.picks[hostId]?.length ?? 0) === 1);

    await evictDurableObject(env.ROOM.get(env.ROOM.idFromName(code)));

    guest.send({ t: "pick", name: "Rahul Dravid" });
    const revealed = await guest.room((r) => r.phase === "reveal");
    expect(revealed.round?.results?.map((r) => r.total).sort((a, b) => b - a)).toEqual([15921, 13288]);
  });

  it("ends a picking round at its deadline when the alarm fires", async () => {
    const code = await createRoom();
    const host = await Client.open(code);
    await host.hello(token("host"), "Ana");
    const guest = await Client.open(code);
    await guest.hello(token("guest"), "Ben");
    host.send({ t: "begin" });
    await host.room((r) => r.phase === "setup");
    host.send({ t: "settings", settings: { picks: 1, timer: 60, rounds: 1 } });
    host.send({ t: "start", stat: "runs", target: 16000 });
    const picking = await host.room((r) => r.phase === "picking");
    expect(picking.round?.deadline).not.toBeNull();

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime((picking.round!.deadline ?? 0) + LATE_MS + 1);
      expect(await runDurableObjectAlarm(env.ROOM.get(env.ROOM.idFromName(code)))).toBe(true);
    } finally {
      vi.useRealTimers();
    }
    const revealed = await host.room((r) => r.phase === "reveal");
    expect(revealed.round?.results).toHaveLength(2);
    expect(revealed.round?.results?.every((r) => r.total === 0 && !r.win)).toBe(true);
  });

  it("drops a player whose phone stops answering pings, and ends the room when it is idle", async () => {
    const code = await createRoom();
    const host = await Client.open(code);
    await host.hello(token("host"), "Ana");
    const stub = env.ROOM.get(env.ROOM.idFromName(code));

    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 80_000);
      await runDurableObjectAlarm(stub);
      expect(await host.closeWith()).toMatchObject({ code: 1001 });
      const probe = await SELF.fetch(`https://rooms.test/rooms/${code}`, { headers: { Origin: "https://gopi.is-a.dev" } });
      expect(await probe.json()).toMatchObject({ exists: true, players: 1 });

      vi.setSystemTime(Date.now() + IDLE_MS + 1_000);
      await runDurableObjectAlarm(stub);
    } finally {
      vi.useRealTimers();
    }
    const gone = await SELF.fetch(`https://rooms.test/rooms/${code}`, { headers: { Origin: "https://gopi.is-a.dev" } });
    expect(await gone.json()).toMatchObject({ exists: false });
  });

  it("closes a socket that never says hello within ten seconds", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + 11_000);
      await runDurableObjectAlarm(stub);
    } finally {
      vi.useRealTimers();
    }
    expect(await c.closeWith()).toMatchObject({ code: 1008 });
  });

  it("closes every socket with expired when the room is deleted", async () => {
    const code = await createRoom();
    const c = await Client.open(code);
    await c.hello(token("host"), "Ana");
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(Date.now() + IDLE_MS + 1_000);
      await runDurableObjectAlarm(stub);
    } finally {
      vi.useRealTimers();
    }
    expect(await c.closeWith()).toMatchObject({ code: CLOSE.expired });
    await runInDurableObject(stub, async (_room, state) => {
      expect((await state.storage.list()).size).toBe(0);
    });
  });
});
