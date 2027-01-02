import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { RoomView } from "@cricket/shared";
import { Scores } from "./Scores";

const room = (over: Partial<RoomView> = {}): RoomView => ({
  code: "ABCDE", gameId: "g", you: "p2", host: "p1", phase: "picking",
  settings: { picks: 3, timer: 60, rounds: 3 },
  players: [
    { id: "p1", name: "Asha", status: "on", wins: 1 },
    { id: "p2", name: "Ben", status: "dropped", wins: 2 },
    { id: "p3", name: "Chloe", status: "away", wins: 2 },
  ],
  round: null, used: { runs: [], wickets: [] }, winners: [],
  ...over,
});

describe("Scores", () => {
  it("lists the most round wins first, ties keeping join order", () => {
    const html = renderToStaticMarkup(<Scores room={room()} />);
    const order = ["Ben", "Chloe", "Asha"].map((n) => html.indexOf(`>${n}<`));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect(order[0]).toBeLessThan(order[1]!);
    expect(order[1]).toBeLessThan(order[2]!);
  });

  it("marks the leaders, the player's own row, and anyone dropped or away", () => {
    const html = renderToStaticMarkup(<Scores room={room()} />);
    expect(html.match(/aria-label="leading"/g)).toHaveLength(2);
    expect(html).toContain("(you)");
    expect(html).toContain("Dropped");
    expect(html).toContain("Away");
    expect(html).toContain('aria-label="2 wins"');
    expect(html).toContain('aria-label="1 win"');
  });

  it("gives no leader when nobody has won a round", () => {
    const players = room().players.map((p) => ({ ...p, wins: 0 }));
    const html = renderToStaticMarkup(<Scores room={room({ players })} />);
    expect(html).not.toContain('aria-label="leading"');
  });
});
