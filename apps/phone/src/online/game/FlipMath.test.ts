import { describe, expect, it } from "vitest";
import type { PickView } from "@cricket/shared";
import { flipCards, needsText, rivalLine, roundHeadline, rowSlots, toGoText, totalAfter } from "./FlipMath";

const fmt = (n: number) => n.toLocaleString("en-US");
const p = (name: string, total?: number): PickView => ({ name, total });

describe("flipCards", () => {
  it("counts the most picks anyone has", () => {
    expect(flipCards({ a: [p("x")], b: [p("y"), p("z"), p("w")], c: [] })).toBe(3);
  });

  it("is zero when nobody has picked", () => {
    expect(flipCards({})).toBe(0);
    expect(flipCards({ a: [] })).toBe(0);
  });
});

describe("totalAfter", () => {
  const picks = [p("a", 100), p("b", 250), p("c", 40)];

  it("adds the first k picks only", () => {
    expect(totalAfter(picks, 0)).toBe(0);
    expect(totalAfter(picks, 2)).toBe(350);
    expect(totalAfter(picks, 9)).toBe(390);
  });

  it("counts a pick with no total as nothing", () => {
    expect(totalAfter([p("a"), p("b", 5)], 2)).toBe(5);
  });
});

describe("gap text", () => {
  it("says how far to go, or how far over", () => {
    expect(toGoText(4760, 20000, fmt)).toBe("15,240 to go");
    expect(toGoText(20669, 20000, fmt)).toBe("669 over");
    expect(toGoText(20000, 20000, fmt)).toBe("On target");
  });

  it("says needs for rivals", () => {
    expect(needsText(15790, 20000, fmt)).toBe("needs 4,210");
    expect(needsText(20900, 20000, fmt)).toBe("900 over");
  });
});

describe("rivalLine", () => {
  const picks = [p("Sachin Tendulkar", 34357), p("Ricky Ponting", 13000)];
  const target = 50000;

  it("shows the pick's name and not its number while the card is down", () => {
    const line = rivalLine(picks, { card: 0, up: false, tense: false }, 0, target, fmt);
    expect(line).toBe("Sachin Tendulkar");
    expect(line).not.toContain("34");
  });

  it("adds the number once the card is up", () => {
    expect(rivalLine(picks, { card: 0, up: true, tense: false }, 34357, target, fmt)).toBe("Sachin Tendulkar, 34,357");
  });

  it("says how far they need to go while the last card waits", () => {
    expect(rivalLine(picks, { card: 1, up: false, tense: true }, 34357, target, fmt)).toBe("needs 15,643");
  });

  it("says so when they have no pick at this card", () => {
    expect(rivalLine(picks, { card: 2, up: false, tense: false }, 47357, target, fmt)).toBe("No pick");
  });

  it("shows a pick with no total as a question mark once up", () => {
    expect(rivalLine([p("Brian Lara")], { card: 0, up: true, tense: false }, 0, target, fmt)).toBe("Brian Lara, ?");
  });
});

describe("rowSlots", () => {
  it("keeps seat order while the cards turn", () => {
    expect(rowSlots(["b", "c", "d"], ["d", "b", "c"], false)).toEqual(["b", "c", "d"]);
  });

  it("puts the closest first once sorted, with unranked players last", () => {
    expect(rowSlots(["b", "c", "d", "e"], ["d", "b"], true)).toEqual(["d", "b", "c", "e"]);
  });
});

describe("roundHeadline", () => {
  it("names the winner, a tie, or nobody", () => {
    expect(roundHeadline(["Asha"])).toBe("Asha wins");
    expect(roundHeadline(["Asha", "Ben"])).toBe("Tie: Asha and Ben");
    expect(roundHeadline([])).toBe("Nobody won this round");
  });
});
