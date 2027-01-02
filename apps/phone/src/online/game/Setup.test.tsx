import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView } from "@cricket/shared";
import { Setup, roundLabel } from "./Setup";
import type { RoomLink } from "../types";

const link: RoomLink = {
  status: "open", ended: null, room: null, chat: [], clockOffset: 0,
  send: () => {}, onError: () => () => {},
};

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g", you: "p1", host: "p1", phase: "setup",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players: [
    { id: "p1", name: "Asha", status: "on", wins: 0 },
    { id: "p2", name: "Ben", status: "on", wins: 0 },
  ],
  round: null, used: { runs: [], wickets: [] }, winners: [],
  ...over,
});

describe("roundLabel", () => {
  it("names the next round out of the game's total", () => {
    expect(roundLabel(room())).toBe("Round 1 of 3");
    expect(roundLabel(room({ round: { no: 2, stat: "runs", target: 1, deadline: null, order: [], picks: {} } }))).toBe("Round 3 of 3");
  });
});

describe("Setup", () => {
  it("gives the host the target form, with the start button off until a target is typed", () => {
    const html = renderToStaticMarkup(<Setup link={link} room={room()} />);
    expect(html).toContain("Choose the target");
    expect(html).toContain(">Random<");
    const start = html.match(/<button[^>]*type="submit"[^>]*>/)?.[0] ?? "";
    expect(start).toContain("disabled");
  });

  it("tells everyone else who is choosing, with no form", () => {
    const html = renderToStaticMarkup(<Setup link={link} room={room({ you: "p2" })} />);
    expect(html).toContain("Asha is choosing the target");
    expect(html).not.toContain("Start round");
    expect(html).not.toContain("<form");
  });

  it("shows the round and the scores", () => {
    const html = renderToStaticMarkup(<Setup link={link} room={room({ you: "p2" })} />);
    expect(html).toContain("Round 1 of 3");
    expect(html).toContain("Round wins");
  });
});
