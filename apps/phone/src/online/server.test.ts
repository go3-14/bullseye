import { describe, expect, it } from "vitest";
import { createRoom, roomInfo, serverBase, wsUrl } from "./server";

const BASE = "http://192.168.1.20:8787";

function reply(status: number, body: unknown): typeof fetch {
  return (async () => new Response(JSON.stringify(body), { status })) as typeof fetch;
}

describe("serverBase", () => {
  it("uses the configured address", () => {
    expect(serverBase({ VITE_SERVER_URL: "https://rooms.example.org/", DEV: false }, "phone.local")).toBe("https://rooms.example.org");
  });

  it("uses port 8787 on the page's host in development", () => {
    expect(serverBase({ DEV: true }, "192.168.1.20")).toBe(BASE);
  });

  it("has no server in a production build without one configured", () => {
    expect(serverBase({ DEV: false }, "go3-14.github.io")).toBeNull();
    expect(serverBase({ VITE_SERVER_URL: "  ", DEV: false }, "go3-14.github.io")).toBeNull();
  });
});

describe("wsUrl", () => {
  it("swaps the scheme for the socket", () => {
    expect(wsUrl("ABCDE", BASE)).toBe("ws://192.168.1.20:8787/rooms/ABCDE/ws");
    expect(wsUrl("ABCDE", "https://rooms.example.org")).toBe("wss://rooms.example.org/rooms/ABCDE/ws");
  });

  it("has no address without a server", () => {
    expect(wsUrl("ABCDE", null)).toBeNull();
  });
});

describe("createRoom", () => {
  it("returns the code the server makes", async () => {
    expect(await createRoom(BASE, reply(200, { code: "KMPQR" }))).toBe("KMPQR");
  });

  it("throws when the server refuses or replies with nonsense", async () => {
    await expect(createRoom(BASE, reply(500, {}))).rejects.toThrow();
    await expect(createRoom(BASE, reply(200, { code: "toolong" }))).rejects.toThrow();
    await expect(createRoom(BASE, reply(200, []))).rejects.toThrow();
  });

  it("throws when there is no server", async () => {
    await expect(createRoom(null)).rejects.toThrow();
  });
});

describe("roomInfo", () => {
  it("says whether a room is full", async () => {
    const room = { exists: true, players: 2, full: true, phase: "lobby" };
    expect(await roomInfo("kmpqr", BASE, reply(200, room))).toEqual({ code: "KMPQR", full: true });
    expect(await roomInfo("KMPQR", BASE, reply(200, { ...room, full: false }))).toEqual({ code: "KMPQR", full: false });
  });

  it("returns null for a room that doesn't exist", async () => {
    expect(await roomInfo("KMPQR", BASE, reply(200, { exists: false, players: 0, full: false, phase: null }))).toBeNull();
    expect(await roomInfo("KMPQR", BASE, reply(404, {}))).toBeNull();
  });

  it("throws on a reply without the room's details", async () => {
    await expect(roomInfo("KMPQR", BASE, reply(200, { exists: true }))).rejects.toThrow();
  });

  it("returns null for text that can't be a code, without asking the server", async () => {
    let asked = false;
    const fetcher = (async () => { asked = true; return new Response("{}"); }) as typeof fetch;
    expect(await roomInfo("0O1I", BASE, fetcher)).toBeNull();
    expect(asked).toBe(false);
  });

  it("throws when the server can't be reached", async () => {
    const down = (async () => { throw new TypeError("network"); }) as typeof fetch;
    await expect(roomInfo("KMPQR", BASE, down)).rejects.toThrow();
  });
});
