import type { ErrorCode } from "@cricket/shared";
import type { RoomLink } from "./types";

export type EndedReason = Exclude<RoomLink["ended"], null>;

export const ERROR_TEXT: Record<ErrorCode, string> = {
  "bad-message": "The room didn't understand that. Try again.",
  "room-full": "This room is full.",
  "no-room": "That room doesn't exist. It may have expired.",
  "not-host": "Only the host can do that.",
  "wrong-phase": "That isn't possible right now.",
  "need-players": "At least two players need to be connected to start.",
  "bad-settings": "Those settings aren't allowed.",
  "bad-target": "That target isn't allowed.",
  "bad-name": "Choose a name of 1 to 20 characters.",
  taken: "Someone has already picked that player.",
  "unknown-player": "That player isn't in the list.",
  "slots-full": "Everyone has used all their picks.",
  "too-late": "Too late. The timer has run out.",
  "not-in-round": "You're not in this round.",
  "players-unavailable": "That player's figures aren't available right now.",
  "chat-link": "Links aren't allowed in chat.",
  "chat-slur": "That message was blocked.",
  "chat-too-fast": "Slow down a little.",
  "chat-too-long": "That message is too long.",
};

export const ENDED_TEXT: Record<EndedReason, string> = {
  left: "You left the room.",
  replaced: "This room has been opened on another device or tab, so this one has stopped.",
  full: "This room is full.",
  "no-room": "This room no longer exists.",
  expired: "This room expired after a day with no activity.",
  unreachable: "Can't reach online play. Check your connection. If that's fine, today's free limit may be used up, and it resets at midnight UTC.",
};

/** Messages for errors the server reports that aren't chat ones (Chat shows those itself). */
export function errorText(code: ErrorCode): string {
  return ERROR_TEXT[code];
}
