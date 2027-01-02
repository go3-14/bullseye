import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView } from "@cricket/shared";
import { Over, overHeadline } from "./Over";
import type { RoomLink } from "../types";

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "over",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players: [{ id: "p1", name: "Asha", status: "on", wins: 2 }, { id: "p2", name: "Ben", status: "on", wins: 1 }],
  round: null,
  used: { runs: [], wickets: [] },
  winners: ["p1"],
  ...over,
});

const link = (status: RoomLink["status"] = "open"): RoomLink => ({
  status, ended: null, room: null, chat: [], clockOffset: 0,
  send: () => true, onError: () => () => {},
});

describe("overHeadline", () => {
  it("names the single winner", () => {
    expect(overHeadline(room({ you: "p2" }))).toBe("Asha takes the game.");
  });

  it("speaks to you when you took it", () => {
    expect(overHeadline(room())).toBe("You take the game.");
  });

  it("says who shares a tie", () => {
    expect(overHeadline(room({ you: "p2", winners: ["p1", "p2"] }))).toBe("Asha and You share it.");
    expect(overHeadline(room({ winners: ["p1", "p2"] }))).toBe("You and Ben share it.");
  });

  it("lists three or more sharing", () => {
    const players = [...room().players, { id: "p3", name: "Chloe", status: "away" as const, wins: 2 }];
    expect(overHeadline(room({ you: "p3", players, winners: ["p1", "p2", "p3"] }))).toBe("Asha, Ben and You share it.");
  });

  it("says nobody won when no one took a round", () => {
    expect(overHeadline(room({ winners: [] }))).toBe("Nobody won a round.");
  });

  it("still counts a winner who has gone away", () => {
    const players = room().players.map((p) => (p.id === "p1" ? { ...p, status: "away" as const } : p));
    expect(overHeadline(room({ you: "p2", players }))).toBe("Asha takes the game.");
  });
});

describe("Over", () => {
  it("gives the host a rematch button", () => {
    const html = renderToStaticMarkup(<Over link={link()} room={room()} />);
    expect(html).toContain("Play again");
    expect(html).not.toContain("Waiting for");
  });

  it("makes everyone else wait for the host", () => {
    const html = renderToStaticMarkup(<Over link={link()} room={room({ you: "p2" })} />);
    expect(html).toContain("Waiting for Asha");
    expect(html).not.toContain("Play again");
  });

  it("disables the rematch button while the connection is down", () => {
    const html = renderToStaticMarkup(<Over link={link("reconnecting")} room={room()} />);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Play again/);
  });

  it("shows the final scores", () => {
    const html = renderToStaticMarkup(<Over link={link()} room={room()} />);
    expect(html).toContain("Asha");
    expect(html).toContain("Ben");
  });
});
