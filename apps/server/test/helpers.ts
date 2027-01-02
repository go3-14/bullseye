import { expect } from "vitest";
import { SELF } from "cloudflare:test";
import type { ClientMsg, RoomView, ServerMsg } from "@cricket/shared";

export const ORIGIN = "https://gopi.is-a.dev";

export function token(name: string): string {
  return `token-${name}-${"x".repeat(24)}`;
}

export async function createRoom(): Promise<string> {
  const res = await SELF.fetch("https://rooms.test/rooms", { method: "POST", headers: { Origin: ORIGIN } });
  expect(res.status).toBe(201);
  return ((await res.json()) as { code: string }).code;
}

export async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

/** A browser-like socket: collects every frame and the close event. */
export class Client {
  frames: ServerMsg[] = [];
  raw: string[] = [];
  closed: { code: number; reason: string } | null = null;

  private constructor(readonly ws: WebSocket) {
    ws.addEventListener("message", (e) => {
      const text = String(e.data);
      this.raw.push(text);
      this.frames.push(JSON.parse(text) as ServerMsg);
    });
    ws.addEventListener("close", (e) => {
      this.closed = { code: e.code, reason: e.reason };
    });
  }

  static async open(code: string, origin = ORIGIN): Promise<Client> {
    const res = await SELF.fetch(`https://rooms.test/rooms/${code}/ws`, {
      headers: { Upgrade: "websocket", Origin: origin },
    });
    const ws = res.webSocket;
    if (!ws) throw new Error(`no socket, status ${res.status}`);
    ws.accept();
    return new Client(ws);
  }

  send(msg: ClientMsg | string | Record<string, unknown>): void {
    this.ws.send(typeof msg === "string" ? msg : JSON.stringify(msg));
  }

  mark(): number {
    return this.frames.length;
  }

  /** First frame from index `from` that matches, waiting up to `ms`. */
  async waitFor(pred: (m: ServerMsg) => boolean, from = 0, ms = 3000): Promise<ServerMsg> {
    const end = Date.now() + ms;
    for (;;) {
      const hit = this.frames.slice(from).find(pred);
      if (hit) return hit;
      if (Date.now() > end) throw new Error(`no matching frame; got ${this.raw.slice(from).join(" | ")}`);
      await sleep(5);
    }
  }

  /** Waits for a room view that matches, from index `from`. */
  async room(pred: (r: RoomView) => boolean = () => true, from = 0, ms = 3000): Promise<RoomView> {
    const m = await this.waitFor((f) => f.t === "room" && pred(f.room), from, ms);
    if (m.t !== "room") throw new Error("unreachable");
    return m.room;
  }

  /** The latest room view this socket has received. */
  last(): RoomView {
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i]!;
      if (f.t === "room") return f.room;
    }
    throw new Error("no room frame yet");
  }

  async closeWith(ms = 3000): Promise<{ code: number; reason: string }> {
    const end = Date.now() + ms;
    while (!this.closed) {
      if (Date.now() > end) throw new Error("socket did not close");
      await sleep(5);
    }
    return this.closed;
  }

  /** Sends hello and waits for the reply. */
  async hello(tok: string, name: string): Promise<{ pid: string; room: RoomView }> {
    const from = this.mark();
    this.send({ t: "hello", token: tok, name });
    const m = await this.waitFor((f) => f.t === "room" && f.chat !== undefined, from);
    if (m.t !== "room") throw new Error("unreachable");
    return { pid: m.room.you, room: m.room };
  }
}
