import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView, RoundView } from "@cricket/shared";
import { Picking, pickError, takenLabel } from "./Picking";
import type { RoomLink } from "../types";

const link: RoomLink = {
  status: "open", ended: null, room: null, chat: [], clockOffset: 0,
  send: () => true, onError: () => () => {},
};

const players = [
  { id: "p1", name: "Asha", status: "on" as const, wins: 0 },
  { id: "p2", name: "Ben", status: "on" as const, wins: 0 },
  { id: "p3", name: "Chloe", status: "on" as const, wins: 0 },
];

const round = (over: Partial<RoundView> = {}): RoundView => ({
  no: 1, stat: "runs", target: 30_000, deadline: null,
  order: ["p1", "p2", "p3"],
  picks: {
    p1: [{ name: "Brian Lara" }],
    p2: [{ name: "Sachin Tendulkar" }],
    p3: [],
  },
  ...over,
});

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g", you: "p1", host: "p1", phase: "picking",
  settings: { picks: 2, timer: 60, rounds: 3 }, players,
  round: round(), used: { runs: ["Ricky Ponting"], wickets: [] }, winners: [],
  ...over,
});

describe("takenLabel", () => {
  it("says who holds a name this round, and that it is used", () => {
    const r = round();
    expect(takenLabel(room(), r, "sachin tendulkar", [])).toBe("Picked by Ben");
    expect(takenLabel(room(), r, "Brian Lara", [])).toBe("Picked by you");
    expect(takenLabel(room(), r, "Ricky Ponting", [])).toBe("Used in an earlier round");
  });

  it("counts a pick still on its way as yours, and leaves other names free", () => {
    expect(takenLabel(room(), round(), "Kumar Sangakkara", ["Kumar Sangakkara"])).toBe("Picked by you");
    expect(takenLabel(room(), round(), "Kumar Sangakkara", [])).toBeNull();
  });
});

describe("pickError", () => {
  it("names the cricketer in the message where the server does", () => {
    expect(pickError("taken", "Brian Lara")).toBe("Brian Lara is already picked.");
    expect(pickError("too-late")).toBe("Time is up for this round.");
  });

  it("leaves chat errors to the chat panel", () => {
    expect(pickError("chat-slur")).toBeNull();
  });
});

describe("Picking", () => {
  it("shows the target and the count, with the host's end-round control", () => {
    const html = renderToStaticMarkup(<Picking link={link} room={room()} />);
    expect(html).toContain("30,000");
    expect(html).toContain("Target </span>");
    expect(html).toContain("Round 1 of 3");
    expect(html).toContain("End round now");
  });

  it("tells a player who is not in the round that they are in from the next one", () => {
    const outside = room({ you: "p3", host: "p1", round: round({ order: ["p1", "p2"] }) });
    const html = renderToStaticMarkup(<Picking link={link} room={outside} />);
    expect(html).toContain("You&#x27;re in from the next round.");
    expect(html).not.toContain("Search cricketers");
    expect(html).not.toContain("End round now");
  });

  it("gives a guest no end-round control but keeps the search", () => {
    const html = renderToStaticMarkup(<Picking link={link} room={room({ you: "p2" })} />);
    expect(html).toContain("Search cricketers");
    expect(html).not.toContain("End round now");
  });

  it("never shows a total, even once picks are in", () => {
    const r = round({
      picks: { p1: [{ name: "Brian Lara", total: 11_953, parts: [11953, 0, 0] }], p2: [], p3: [] },
    });
    const html = renderToStaticMarkup(<Picking link={link} room={room({ round: r })} />);
    expect(html).not.toContain("11,953");
    expect(html).not.toContain("11953");
  });

  it("shows each picked card with a swap button, and the search on the next empty one", () => {
    const html = renderToStaticMarkup(<Picking link={link} room={room()} />);
    expect(html).toContain("Brian Lara");
    expect(html).toContain("Swap this card");
    expect(html).toContain("Your last card");
    expect(html).toContain("Search cricketers");
  });

  it("says the cards are down, and who is still picking, once every slot is full", () => {
    const full = round({ picks: { p1: [{ name: "Brian Lara" }, { name: "Ricky Ponting" }], p2: [{ name: "Sachin Tendulkar" }], p3: [] } });
    const html = renderToStaticMarkup(<Picking link={link} room={room({ round: full })} />);
    expect(html).toContain("Your cards are down. Waiting for Ben and Chloe.");
    expect(html).not.toContain("Search cricketers");
  });

  it("does not wait for a player who has gone", () => {
    const full = round({ picks: { p1: [{ name: "Brian Lara" }, { name: "Ricky Ponting" }], p2: [], p3: [] } });
    const gone = [players[0]!, { ...players[1]!, status: "away" as const }, players[2]!];
    expect(renderToStaticMarkup(<Picking link={link} room={room({ round: full, players: gone })} />)).toContain("Waiting for Chloe.");
  });

  it("gives each rival a labelled count of picks out of the slots", () => {
    const html = renderToStaticMarkup(<Picking link={link} room={room()} />);
    expect(html).toContain('aria-label="1 of 2"');
    expect(html).toContain('aria-label="0 of 2"');
    expect(html).not.toContain("Asha</span>");
  });

  it("marks dropped and away players, and who has filled their slots", () => {
    const withStatus = room({
      players: [players[0]!, { ...players[1]!, status: "dropped" }, { ...players[2]!, status: "away" }],
    });
    const html = renderToStaticMarkup(<Picking link={link} room={withStatus} />);
    expect(html).toContain("Dropped");
    expect(html).toContain("Away");
    expect(html).toContain("1 of 2");
  });
});
