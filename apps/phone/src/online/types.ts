import type { ChatMsg, ClientMsg, ErrorCode, RoomView } from "@cricket/shared";

/** The phone's live connection to a room, as screens see it. */
export interface RoomLink {
  /** connecting: first time. reconnecting: dropped, trying again. closed: finished, see `ended`. */
  status: "connecting" | "open" | "reconnecting" | "closed";
  /** Why it closed for good. unreachable: the server never answered. */
  ended: "left" | "replaced" | "full" | "no-room" | "expired" | "unreachable" | null;
  /** The latest room from the server; kept while reconnecting. */
  room: RoomView | null;
  chat: ChatMsg[];
  /** Add to Date.now() to get the server's time. */
  clockOffset: number;
  /** False when not connected: nothing was sent, and the player has been told. */
  send: (msg: ClientMsg) => boolean;
  /** Called for every error the server reports. Returns an unsubscribe function. */
  onError: (fn: (code: ErrorCode, name?: string) => void) => () => void;
}

/** Props every in-room screen takes. `room` is never null here. */
export interface ScreenProps {
  link: RoomLink;
  room: RoomView;
}
