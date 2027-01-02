import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView, RoundView } from "@cricket/shared";
import type { Flip } from "@/table/useFlip";
import { FlipStage } from "./FlipStage";

const players = [
  { id: "p1", name: "Asha", status: "on" as const, wins: 0 },
  { id: "p2", name: "Ben", status: "on" as const, wins: 0 },
  { id: "p3", name: "Chloe", status: "on" as const, wins: 0 },
];

const round: RoundView = {
  no: 1, stat: "runs", target: 20000, deadline: null,
  order: ["p1", "p2", "p3"],
  picks: {
    p1: [{ name: "Virat Kohli", total: 4000 }, { name: "Brian Lara", total: 1000 }],
    p2: [{ name: "Sachin Tendulkar", total: 34357 }],
    p3: [{ name: "Ricky Ponting", total: 13000 }, { name: "Jacques Kallis", total: 25534 }, { name: "Shane Warne", total: 3154 }],
  },
};

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "reveal",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players, round, used: { runs: [], wickets: [] }, winners: [],
  ...over,
});

const flip = (over: Partial<Flip> = {}): Flip => ({
  card: 0, up: false, turned: 0, tense: false, done: false, tapped: false,
  tap: () => {}, skip: () => {}, ...over,
});

const html = (f: Flip, r: RoundView = round) => renderToStaticMarkup(<FlipStage room={room({ round: r })} r={r} flip={f} onSkip={() => {}} />);

describe("FlipStage", () => {
  it("counts your total and what is left to go, from the turned cards only", () => {
    expect(html(flip({ turned: 0 }))).toContain("20,000 to go");
    expect(html(flip({ card: 1, up: true, turned: 2 }))).toContain("15,000 to go");
  });

  it("keeps a card's number off the page until it is turned", () => {
    const down = html(flip({ card: 0, up: false, turned: 0 }));
    expect(down).not.toContain("4,000");
    expect(down).not.toContain("34,357");
    expect(down).toContain("Virat Kohli");
    expect(html(flip({ card: 0, up: true, turned: 1 }))).toContain("4,000");
  });

  it("shows rivals' names, and their totals only once turned", () => {
    const down = html(flip({ card: 0, up: false, turned: 0 }));
    expect(down).toContain("Tendulkar");
    expect(down).toContain("Ponting");
    expect(down).not.toContain("34,357");
    expect(html(flip({ card: 0, up: true, turned: 1 }))).toContain("Tendulkar 34,357");
  });

  it("says needs for rivals while the last card waits", () => {
    const out = html(flip({ card: 2, up: false, turned: 2, tense: true }));
    expect(out).toContain("14,357 over");
    expect(out).toContain("18,534 over");
    expect(out).not.toContain("Shane Warne");
  });

  it("shows a quiet placeholder where you had no pick", () => {
    const out = html(flip({ card: 1, up: true, turned: 2 }), { ...round, picks: { ...round.picks, p1: [{ name: "Virat Kohli", total: 4000 }] } });
    expect(out).toContain("You had no pick here.");
  });

  it("can be tapped on, with or without a card of your own, until it is done", () => {
    const none = { ...round, picks: { ...round.picks, p1: [] } };
    expect(html(flip())).toContain("Turn over Virat Kohli");
    expect(html(flip(), none)).not.toContain("disabled=\"\"");
    expect(html(flip({ done: true, card: 2, up: true, turned: 3 }))).not.toContain("card-tap");
  });

  it("offers skip until the flip is done", () => {
    expect(html(flip())).not.toContain("invisible");
    expect(html(flip({ done: true, card: 2, up: true, turned: 3 }))).toContain("invisible");
  });

  it("does not reveal the result while the cards turn", () => {
    const out = html(flip({ card: 1, up: true, turned: 2 }));
    expect(out).not.toContain("Round wins");
    expect(out).not.toContain("wins");
    expect(out).not.toContain("aria-label=\"leading\"");
  });
});
