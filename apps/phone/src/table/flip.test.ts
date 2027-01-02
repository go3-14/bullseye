import { describe, expect, it } from "vitest";
import { armFlip, disarmFlip, DOWN_MS, flipView, flipWait, isArmed, LAST_DOWN_MS, lastStep, UP_MS } from "./flip";

describe("flipView", () => {
  it("shows each card down and then up, counting only turned cards", () => {
    expect(flipView(0, 3)).toEqual({ card: 0, up: false, turned: 0, tense: false, done: false });
    expect(flipView(1, 3)).toEqual({ card: 0, up: true, turned: 1, tense: false, done: false });
    expect(flipView(2, 3)).toMatchObject({ card: 1, up: false, turned: 1 });
  });

  it("is tense only while the last card is down, and done once it is up", () => {
    expect(flipView(4, 3)).toMatchObject({ card: 2, tense: true, done: false });
    expect(flipView(5, 3)).toMatchObject({ card: 2, up: true, turned: 3, tense: false, done: true });
  });

  it("copes with one card, no cards and steps past the end", () => {
    expect(flipView(0, 1)).toMatchObject({ tense: true, done: false });
    expect(flipView(1, 1)).toMatchObject({ turned: 1, done: true });
    expect(flipView(0, 0)).toMatchObject({ turned: 0, done: true });
    expect(flipView(99, 2)).toEqual(flipView(lastStep(2), 2));
  });
});

describe("flipWait", () => {
  it("turns by itself, slower for the last card, and stops at the end", () => {
    expect([0, 1, 2, 3].map((s) => flipWait(s, 2))).toEqual([DOWN_MS, UP_MS, LAST_DOWN_MS, null]);
    expect(flipWait(0, 0)).toBeNull();
  });
});

describe("arming", () => {
  it("plays only rounds whose picking was seen", () => {
    expect(isArmed("g:1")).toBe(false);
    armFlip("g:1");
    expect(isArmed("g:1")).toBe(true);
    expect(isArmed("g:2")).toBe(false);
    disarmFlip("g:1");
    expect(isArmed("g:1")).toBe(false);
  });
});
