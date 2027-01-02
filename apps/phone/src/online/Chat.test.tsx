import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ChatMsg, RoomView } from "@cricket/shared";
import { Chat, chatError, countUnread } from "./Chat";
import type { RoomLink } from "./types";

const msg = (id: string, pid: string, text = "hi", masked = text): ChatMsg => ({ id, pid, name: pid === "p1" ? "Asha" : "Ben", text, masked, at: 1_700_000_000_000 });

const room: RoomView = {
  code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "picking",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players: [{ id: "p1", name: "Asha", status: "on", wins: 0 }, { id: "p2", name: "Ben", status: "on", wins: 0 }],
  round: null, used: { runs: [], wickets: [] }, winners: [],
};

const link = (chat: ChatMsg[]): RoomLink => ({
  status: "open", ended: null, room: null, chat, clockOffset: 0,
  send: () => true, onError: () => () => {},
});

describe("countUnread", () => {
  const chat = [msg("a", "p2"), msg("b", "p1"), msg("c", "p2")];

  it("counts messages from others after the last one seen", () => {
    expect(countUnread(chat, "a", "p1")).toBe(1);
    expect(countUnread(chat, null, "p1")).toBe(2);
  });

  it("does not count your own messages", () => {
    expect(countUnread([msg("a", "p1"), msg("b", "p1")], null, "p1")).toBe(0);
  });

  it("is zero when everything has been seen", () => {
    expect(countUnread(chat, "c", "p1")).toBe(0);
  });

  it("is zero when the last seen message is no longer in the chat", () => {
    expect(countUnread(chat, "gone", "p1")).toBe(0);
  });
});

describe("chatError", () => {
  it("explains chat problems in plain words", () => {
    expect(chatError("chat-link")).toBe("Links are not allowed in chat.");
    expect(chatError("chat-too-fast")).toMatch(/too fast/);
    expect(chatError("chat-too-long")).toContain("200");
  });

  it("leaves other errors to the screens", () => {
    expect(chatError("not-host")).toBeNull();
  });
});

describe("Chat button", () => {
  it("does not count the history that is there when the page opens", () => {
    const html = renderToStaticMarkup(<Chat link={link([msg("a", "p2"), msg("b", "p2")])} room={room} />);
    expect(html).toContain('aria-label="Chat"');
    expect(html).not.toContain("unread");
  });
});
