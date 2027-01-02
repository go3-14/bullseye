import { CODE_LENGTH } from "@cricket/shared";
import { normaliseCode } from "./code";

const DEV_PORT = 8787;

/** The room server's address, or null when this build has none (production without VITE_SERVER_URL). */
export function serverBase(env: { VITE_SERVER_URL?: string; DEV?: boolean }, hostname: string): string | null {
  const configured = env.VITE_SERVER_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (env.DEV) return `http://${hostname}:${DEV_PORT}`;
  return null;
}

const BASE = serverBase(import.meta.env, globalThis.location?.hostname ?? "localhost");

/** False when online play is not available in this build, so Home hides it. */
export const onlineAvailable = BASE !== null;

/** The WebSocket address for a room, or null when there is no server. */
export function wsUrl(code: string, base: string | null = BASE): string | null {
  if (base === null) return null;
  return `${base.replace(/^http/, "ws")}/rooms/${code}/ws`;
}

export interface RoomInfo {
  code: string;
  full: boolean;
}

type Fetch = typeof fetch;

/** Creates a room and returns its code. Throws when the server can't be reached or refuses. */
export async function createRoom(base: string | null = BASE, fetcher: Fetch = fetch): Promise<string> {
  if (base === null) throw new Error("no server");
  const res = await fetcher(`${base}/rooms`, { method: "POST" });
  if (!res.ok) throw new Error(`create failed: ${res.status}`);
  const body: unknown = await res.json();
  const code = typeof body === "object" && body !== null && "code" in body ? body.code : null;
  if (typeof code !== "string" || code.length !== CODE_LENGTH) throw new Error("bad create reply");
  return code;
}

/** Whether a room exists and has space. Null when there is no such room. Throws when the server can't be reached. */
export async function roomInfo(code: string, base: string | null = BASE, fetcher: Fetch = fetch): Promise<RoomInfo | null> {
  if (base === null) throw new Error("no server");
  const id = normaliseCode(code);
  if (id === null) return null;
  const res = await fetcher(`${base}/rooms/${id}`, { method: "GET" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`room lookup failed: ${res.status}`);
  const body: unknown = await res.json();
  if (typeof body !== "object" || body === null || !("exists" in body) || !("full" in body)) {
    throw new Error("bad room reply");
  }
  if (body.exists !== true) return null;
  if (typeof body.full !== "boolean") throw new Error("bad room reply");
  return { code: id, full: body.full };
}
