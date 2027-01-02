import { describe, expect, it } from "vitest";
import type { Pick } from "@/game/types";
import { gapLine, gridColumns, runningTotal, slotHeading, winnerHeadline } from "./labels";

const fmt = (n: number) => n.toLocaleString("en-GB");

describe("slotHeading", () => {
  it("names the card being filled", () => {
    expect(slotHeading("Sam", 0, 3)).toBe("Sam's first card");
    expect(slotHeading("Sam", 1, 3)).toBe("Sam's next card");
    expect(slotHeading("Sam", 2, 3)).toBe("Sam's last card");
  });

  it("calls a single card the first card", () => {
    expect(slotHeading("Sam", 0, 1)).toBe("Sam's first card");
  });
});

describe("winnerHeadline", () => {
  it("says who takes it, sharing it when it is a tie", () => {
    expect(winnerHeadline(["Sam"])).toBe("Sam takes it.");
    expect(winnerHeadline(["Sam", "Priya"])).toBe("Sam and Priya share it.");
    expect(winnerHeadline(["Sam", "Priya", "Ali"])).toBe("Sam, Priya and Ali share it.");
    expect(winnerHeadline([])).toBe("Nobody won this round.");
  });
});

describe("gridColumns", () => {
  it("fits every player on screen up to eight", () => {
    expect(gridColumns(1)).toBe(1);
    expect(gridColumns(2)).toBe(2);
    expect(gridColumns(6)).toBe(2);
    expect(gridColumns(7)).toBe(3);
    expect(gridColumns(8)).toBe(3);
  });
});

describe("gapLine", () => {
  it("says how far short or past the target a total is", () => {
    expect(gapLine(5000, 800, fmt)).toBe("needs 4,200");
    expect(gapLine(5000, 5900, fmt)).toBe("900 over");
    expect(gapLine(5000, 5000, fmt)).toBe("On target");
  });
});

describe("runningTotal", () => {
  const pick = (total: number | null, fix?: number): Pick => ({ name: "x", total, ...(fix != null ? { fix } : {}) });
  it("adds only the turned picks, using corrections and typed values", () => {
    const picks = [pick(100), pick(50, 70), pick(null)];
    expect(runningTotal(picks, 0)).toBe(0);
    expect(runningTotal(picks, 2)).toBe(170);
    expect(runningTotal(picks, 3)).toBe(170);
  });
});
