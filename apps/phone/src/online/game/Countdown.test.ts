import { describe, expect, it } from "vitest";
import { announcement, formatClock, secondsLeft } from "./Countdown";

describe("secondsLeft", () => {
  it("counts whole seconds up from the server's clock", () => {
    // The phone's clock is 5 seconds behind the server (offset +5000).
    expect(secondsLeft(100_000, 5_000, 89_000)).toBe(6);
    expect(secondsLeft(100_000, 5_000, 94_200)).toBe(1);
  });

  it("never goes below zero", () => {
    expect(secondsLeft(100_000, 0, 120_000)).toBe(0);
  });
});

describe("announcement", () => {
  it("speaks once when the count passes 30 and once at 10", () => {
    expect(announcement(31, 30)).toBe("30 seconds left");
    expect(announcement(11, 10)).toBe("10 seconds left");
  });

  it("stays quiet on every other tick", () => {
    expect(announcement(30, 29)).toBeNull();
    expect(announcement(45, 44)).toBeNull();
    expect(announcement(10, 9)).toBeNull();
  });

  it("does not speak at 0, and announces 10 when the count jumps past 30", () => {
    expect(announcement(1, 0)).toBeNull();
    expect(announcement(35, 9)).toBe("10 seconds left");
  });
});

describe("formatClock", () => {
  it("shows minutes and padded seconds", () => {
    expect(formatClock(75)).toBe("1:15");
    expect(formatClock(9)).toBe("0:09");
    expect(formatClock(0)).toBe("0:00");
  });
});
