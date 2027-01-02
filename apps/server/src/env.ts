import type { Room } from "./room";

declare global {
  interface Env {
    ROOM: DurableObjectNamespace<Room>;
    /** Comma-separated origins allowed to call the server. */
    ALLOWED_ORIGINS: string;
    /** "1" also allows localhost and private LAN addresses. Local testing only. */
    DEV_ORIGINS?: string;
    PLAYERS_URL: string;
  }
  namespace Cloudflare {
    interface Env extends globalThis.Env {}
  }
}

export {};
