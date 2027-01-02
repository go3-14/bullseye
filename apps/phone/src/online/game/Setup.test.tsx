import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView } from "@cricket/shared";
import { Setup } from "./Setup";
import type { RoomLink } from "../types";

const link: RoomLink = {
  status: "open", ended: null, room: null, chat: [], clockOffset: 0,
  send: () => true, onError: () => () => {},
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

describe("Setup", () => {
  it("gives the host the target card for the next round", () => {
    const last = { no: 2, stat: "runs" as const, target: 1, deadline: null, order: [], picks: {} };
    const html = renderToStaticMarkup(<Setup link={link} room={room({ round: last })} />);
    for (const t of ["Round 3 of 3", "Everyone picks 3 cricketers", "Random", "Start round"]) expect(html).toContain(t);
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
