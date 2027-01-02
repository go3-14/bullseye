import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView, RoundView } from "@cricket/shared";
import { armFlip } from "@/table/flip";
import { Reveal } from "./Reveal";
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
    { pid: "p3", total: 0, diff: -5000, win: false },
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
  send: () => true, onError: () => () => {},
});

const html = (r: RoomView) => renderToStaticMarkup(<Reveal link={link()} room={r} />);
const withWins = (...wins: boolean[]) => room(round({ results: round().results!.map((x, i) => ({ ...x, win: wins[i]! })) }));

describe("Reveal headline", () => {
  it("names the winner", () => expect(html(room())).toContain("Asha takes it."));
  it("names every winner on a tie", () => expect(html(withWins(true, true, false))).toContain("Asha and Ben share it."));
  it("says nobody won when there is no winner", () => {
    expect(html(withWins(false, false, false))).toContain("Nobody won this round");
    expect(html(withWins(false, false, false))).not.toContain(", winner");
  });
});

describe("Reveal", () => {
  it("lists results closest first, as the server ranked them, with the winner's picks open", () => {
    const out = html(room());
    for (const t of ["4,900", "100 under", "5,300", "300 over", "Sachin Tendulkar", "Test 15,921, ODI 18,426, T20I 1,627"]) expect(out).toContain(t);
    const list = out.slice(out.indexOf("aria-expanded"));
    expect(list.indexOf("Asha")).toBeLessThan(list.indexOf("Ben"));
    expect(list.indexOf("Ben")).toBeLessThan(list.indexOf("Chloe"));
  });

  it("runs the race to the flag", () => expect(html(room())).toContain("animate-run"));

  it("has no way to change a total", () => expect(html(room())).not.toContain("Fix "));

  it("shows the source of each pick", () => {
    const html = renderToStaticMarkup(<Reveal link={link()} room={room()} />);
    expect(html).toContain("Cricinfo, 2025-01");
  });

  it("says so when the winner's card has no picks, and marks who has gone", () => {
    const r = withWins(false, false, true);
    r.players = players.map((p) => (p.id === "p3" ? { ...p, status: "away" } : p));
    expect(html(r)).toContain("No picks");
    expect(html(r)).toContain("Chloe (away)");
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


  it("renders nothing without a round", () => {
    expect(renderToStaticMarkup(<Reveal link={link()} room={room(null)} />)).toBe("");
  });

  it("keeps the host's button pinned to the bottom", () => {
    expect(html(room())).toContain("sticky bottom-0");
  });
});

describe("Reveal flip", () => {
  // Armed rounds play the flip once; these use their own game ids so the armed set does not leak between tests.
  it("shows the cards, not the result, for a round picked on this visit", () => {
    armFlip("flip-a:1");
    const out = html(room(round(), { gameId: "flip-a" }));
    expect(out).toContain("5,000 to go");
    expect(out).toContain("Sachin");
    expect(out).not.toContain("Next round");
    expect(out).not.toContain("Round wins");
    expect(out).not.toContain("wins");
  });

  it("goes straight to the result for a round that was not armed", () => {
    expect(html(room(round(), { gameId: "flip-b" }))).toContain("Asha wins");
  });

  it("skips the flip for someone who was not in the round", () => {
    armFlip("flip-c:1");
    const out = html(room(round(), { gameId: "flip-c", you: "p9" }));
    expect(out).not.toContain("to go");
    expect(out).toContain("Asha wins");
  });

  it("has a polite live region that is empty until the result is in", () => {
    armFlip("flip-d:1");
    expect(html(room(round(), { gameId: "flip-d" }))).toContain('aria-live="polite" class="sr-only"></p>');
  });
});
