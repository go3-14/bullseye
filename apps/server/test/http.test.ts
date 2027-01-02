import { describe, expect, it } from "vitest";
import { env, runInDurableObject } from "cloudflare:test";
import { SELF } from "cloudflare:test";
import { CODE_ALPHABET, CODE_LENGTH, CLOSE } from "@cricket/shared";
import { Client, createRoom, ORIGIN } from "./helpers";

describe("rooms over HTTP", () => {
  it("creates a room with a code from the alphabet", async () => {
    const code = await createRoom();
    expect(code).toHaveLength(CODE_LENGTH);
    for (const ch of code) expect(CODE_ALPHABET).toContain(ch);
  });

  it("reports an existing room, case-insensitively", async () => {
    const code = await createRoom();
    const res = await SELF.fetch(`https://rooms.test/rooms/${code.toLowerCase()}`, { headers: { Origin: ORIGIN } });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ exists: true, players: 0, full: false, phase: "lobby" });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });

  it("reports an unknown room and writes nothing for it", async () => {
    const code = "ZZZZ2";
    const res = await SELF.fetch(`https://rooms.test/rooms/${code}`, { headers: { Origin: ORIGIN } });
    expect(await res.json()).toEqual({ exists: false, players: 0, full: false, phase: null });
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    await runInDurableObject(stub, async (_room, state) => {
      expect((await state.storage.list()).size).toBe(0);
      expect(await state.storage.getAlarm()).toBeNull();
    });
  });

  it("refuses a websocket for an unknown room by closing it with noRoom, writing nothing", async () => {
    const code = "ZZZZ3";
    const client = await Client.open(code);
    expect(await client.closeWith()).toMatchObject({ code: CLOSE.noRoom });
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    await runInDurableObject(stub, async (_room, state) => {
      expect((await state.storage.list()).size).toBe(0);
    });
  });

  it("refuses a bad origin with 403 on every route", async () => {
    const bad = { Origin: "https://evil.example" };
    expect((await SELF.fetch("https://rooms.test/rooms", { method: "POST", headers: bad })).status).toBe(403);
    expect((await SELF.fetch("https://rooms.test/rooms/ABCDE", { headers: bad })).status).toBe(403);
    const ws = await SELF.fetch("https://rooms.test/rooms/ABCDE/ws", { headers: { ...bad, Upgrade: "websocket" } });
    expect(ws.status).toBe(403);
  });

  it("refuses a websocket with no origin", async () => {
    const code = await createRoom();
    const res = await SELF.fetch(`https://rooms.test/rooms/${code}/ws`, { headers: { Upgrade: "websocket" } });
    expect(res.status).toBe(403);
  });

  it("answers a preflight for an allowed origin and refuses others", async () => {
    const ok = await SELF.fetch("https://rooms.test/rooms", { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Methods")).toContain("POST");
    const no = await SELF.fetch("https://rooms.test/rooms", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(no.status).toBe(403);
  });

  it("answers a websocket route without an upgrade header with 426", async () => {
    const code = await createRoom();
    const res = await SELF.fetch(`https://rooms.test/rooms/${code}/ws`, { headers: { Origin: ORIGIN } });
    expect(res.status).toBe(426);
  });

  it("answers unknown paths with 404", async () => {
    const res = await SELF.fetch("https://rooms.test/nothing-here", { headers: { Origin: ORIGIN } });
    expect(res.status).toBe(404);
  });
});
