import { CODE_ALPHABET, CODE_LENGTH } from "@cricket/shared";
import { isAllowedOrigin } from "./origin";

export { Room } from "./room";

const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);
const MAX_CODE_TRIES = 5;

/** Largest multiple of the alphabet size that fits a byte, so codes are unbiased. */
const BYTE_LIMIT = 256 - (256 % CODE_ALPHABET.length);

export function randomCode(): string {
  let out = "";
  const bytes = new Uint8Array(CODE_LENGTH * 2);
  while (out.length < CODE_LENGTH) {
    crypto.getRandomValues(bytes);
    for (const b of bytes) {
      if (b < BYTE_LIMIT && out.length < CODE_LENGTH) out += CODE_ALPHABET[b % CODE_ALPHABET.length];
    }
  }
  return out;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

function corsHeaders(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await route(req, env);
    } catch {
      return json({ error: "server-error" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const origin = req.headers.get("Origin");
  const devOrigins = env.DEV_ORIGINS === "1";
  const allowed = origin !== null && isAllowedOrigin(origin, env.ALLOWED_ORIGINS, devOrigins);
  if (origin !== null && !allowed) return new Response("forbidden origin", { status: 403 });

  if (req.method === "OPTIONS") {
    return allowed ? new Response(null, { status: 204, headers: corsHeaders(origin) }) : new Response(null, { status: 403 });
  }
  const cors = allowed ? corsHeaders(origin) : {};

  if (url.pathname === "/rooms" && req.method === "POST") {
    for (let i = 0; i < MAX_CODE_TRIES; i++) {
      const code = randomCode();
      const stub = env.ROOM.get(env.ROOM.idFromName(code));
      if (await stub.create(code)) return json({ code }, 201, cors);
    }
    return json({ error: "no-code" }, 503, cors);
  }

  const match = /^\/rooms\/([^/]+)(\/ws)?$/.exec(url.pathname);
  if (!match) return json({ error: "not-found" }, 404, cors);
  const code = decodeURIComponent(match[1]!).toUpperCase();
  if (!CODE_RE.test(code)) {
    if (match[2]) return new Response("no room", { status: 404 });
    return json({ exists: false, players: 0, full: false, phase: null }, 200, cors);
  }
  const stub = env.ROOM.get(env.ROOM.idFromName(code));

  if (match[2]) {
    if (req.method !== "GET") return new Response("method not allowed", { status: 405 });
    if (!allowed) return new Response("forbidden origin", { status: 403 });
    if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("expected websocket", { status: 426 });
    return stub.fetch(req);
  }

  if (req.method !== "GET") return json({ error: "method-not-allowed" }, 405, cors);
  return json(await stub.info(), 200, cors);
}
