import { describe, expect, it } from "vitest";
import { LAND_MS, pickHeading, railFocus, stillPicking, waitingText } from "./PickLogic";

describe("pickHeading", () => {
  it("names the card by its place in the row", () => {
    expect(pickHeading(0, 3)).toBe("Your first card");
    expect(pickHeading(1, 3)).toBe("Your next card");
    expect(pickHeading(2, 3)).toBe("Your last card");
  });

  it("treats a single card as the first and last", () => {
    expect(pickHeading(0, 1)).toBe("Your first card");
  });
});

describe("railFocus", () => {
  it("holds on the card that has just landed", () => {
    expect(railFocus(1, 2, 3)).toBe(1);
    expect(LAND_MS).toBeGreaterThan(0);
  });

  it("moves to the first empty slot once nothing has just landed", () => {
    expect(railFocus(null, 2, 5)).toBe(2);
  });

  it("stays on the last card when every slot is full", () => {
    expect(railFocus(null, 3, 3)).toBe(2);
    expect(railFocus(null, 1, 1)).toBe(0);
  });
});

describe("stillPicking", () => {
  it("lists the players short of their slots, in round order", () => {
    const counts: Record<string, number> = { a: 2, b: 1, c: 0 };
    expect(stillPicking(["a", "b", "c"], (pid) => counts[pid]!, 2)).toEqual(["b", "c"]);
  });

  it("is empty when everyone is full", () => {
    expect(stillPicking(["a"], () => 3, 3)).toEqual([]);
  });
});

describe("waitingText", () => {
  it("names up to two players, then counts", () => {
    expect(waitingText([])).toBe("");
    expect(waitingText(["Ben"])).toBe("Waiting for Ben.");
    expect(waitingText(["Ben", "Chloe", "Dev"])).toBe("Waiting for 3 players.");
  });
});
