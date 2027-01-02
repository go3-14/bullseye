import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView, RoundView } from "@cricket/shared";
import { Reveal, offBy, partsLine, roundHeadline } from "./Reveal";
import type { RoomLink } from "../types";

const players = [
  { id: "p1", name: "Asha", status: "on" as const, wins: 0 },
  { id: "p2", name: "Ben", status: "on" as const, wins: 0 },
  { id: "p3", name: "Chloe", status: "on" as const, wins: 0 },
];

const round = (over: Partial<RoundView> = {}): RoundView => ({
  no: 1, stat: "runs", target: 5000, deadline: null,
  order: ["p1", "p2", "p3"],
  picks: {
    p1: [{ name: "Sachin Tendulkar", total: 4900, parts: [15921, 18426, 1627], src: "c", asof: "2025-01" }],
    p2: [{ name: "Rahul Dravid", total: 5300, parts: [13288, 10889, 31], src: "c", asof: "2025-01" }],
    p3: [],
  },
  results: [
    { pid: "p1", total: 4900, diff: -100, win: true },
    { pid: "p2", total: 5300, diff: 300, win: false },
  ],
  ...over,
});

const room = (r: RoundView | null = round(), over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g1", you: "p1", host: "p1", phase: "reveal",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players, round: r, used: { runs: [], wickets: [] }, winners: [],
  ...over,
});

const link = (status: RoomLink["status"] = "open"): RoomLink => ({
  status, ended: null, room: null, chat: [], clockOffset: 0,
  send: () => {}, onError: () => () => {},
});

describe("roundHeadline", () => {
  it("names the winner", () => {
    expect(roundHeadline(room(), round().results!)).toBe("Asha wins");
  });

  it("says nobody won when there is no winner", () => {
    const results = round().results!.map((x) => ({ ...x, win: false }));
    expect(roundHeadline(room(), results)).toBe("Nobody won this round");
  });

  it("names every winner on a tie", () => {
    const results = round().results!.map((x) => ({ ...x, win: true }));
    expect(roundHeadline(room(), results)).toBe("Tie: Asha and Ben");
  });
});

describe("offBy", () => {
  it("says how far over or under the target", () => {
    expect(offBy("runs", 300)).toBe("300 over");
    expect(offBy("runs", -100)).toBe("100 under");
    expect(offBy("wickets", 0)).toBe("Exactly on target");
  });
});

describe("partsLine", () => {
  it("gives the Test, ODI and T20I figures", () => {
    expect(partsLine({ name: "x", parts: [15921, 18426, 1627] })).toBe("Test 15,921, ODI 18,426, T20I 1,627");
  });

  it("is empty when there are no parts", () => {
    expect(partsLine({ name: "x" })).toBeNull();
  });
});

describe("Reveal", () => {
  it("lists results with the winner starred, its total and its over or under", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room()} />);
    expect(html).toContain("★");
    expect(html).toContain("4,900");
    expect(html).toContain("100 under");
    expect(html).toContain("300 over");
    expect(html).toContain("Test 15,921, ODI 18,426, T20I 1,627");
    expect(html.indexOf("Asha")).toBeLessThan(html.indexOf("Ben"));
  });

  it("shows the source of each pick", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room()} />);
    expect(html).toContain("Cricinfo, 2025-01");
  });

  it("marks a player with no picks", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room()} />);
    expect(html).toContain("No picks");
    expect(html).toContain("Chloe");
  });

  it("gives the host the next round button", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room()} />);
    expect(html).toContain("Next round");
    expect(html).not.toContain("Waiting for");
  });

  it("gives the host the final scores button after the last round", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room(round({ no: 3 }))} />);
    expect(html).toContain("See final scores");
  });

  it("makes other players wait for the host", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room(round(), { you: "p2" })} />);
    expect(html).toContain("Waiting for Asha");
    expect(html).not.toContain("Next round");
  });

  it("says nobody won when no one is ranked first", () => {
    const r = round({ results: round().results!.map((x) => ({ ...x, win: false })) });
    const html = renderToStaticMarkup(<Reveal link={link()} room={room(r)} />);
    expect(html).toContain("Nobody won this round");
    expect(html).not.toContain("★");
  });

  it("renders nothing without a round", () => {
    expect(renderToStaticMarkup(<Reveal link={link()} room={room(null)} />)).toBe("");
  });
});
