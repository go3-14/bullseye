import { describe, expect, it } from "vitest";
import { MAX_NAME } from "@cricket/shared";
import { cleanName, normaliseCode, roomCodeFrom } from "./code";

describe("normaliseCode", () => {
  it("upper-cases and ignores spaces and dashes", () => {
    expect(normaliseCode(" kmp-qr ")).toBe("KMPQR");
  });

  it("rejects the wrong length or letters that aren't in the code alphabet", () => {
    expect(normaliseCode("KMPQ")).toBeNull();
    expect(normaliseCode("KMPQRS")).toBeNull();
    expect(normaliseCode("ABCD0")).toBeNull();
    expect(normaliseCode("ABCDI")).toBeNull();
  });
});

describe("roomCodeFrom", () => {
  it("reads the room from the query string", () => {
    expect(roomCodeFrom("?room=kmpqr")).toBe("KMPQR");
    expect(roomCodeFrom("?other=1&room=KMPQR")).toBe("KMPQR");
  });

  it("returns null without a usable room", () => {
    expect(roomCodeFrom("")).toBeNull();
    expect(roomCodeFrom("?room=")).toBeNull();
    expect(roomCodeFrom("?room=ZZZ")).toBeNull();
  });
});

describe("cleanName", () => {
  it("trims, collapses spaces and limits the length", () => {
    expect(cleanName("  Silly   Mid-Off ")).toBe("Silly Mid-Off");
    expect(cleanName("x".repeat(MAX_NAME + 10))).toHaveLength(MAX_NAME);
  });

  it("returns null for a blank name", () => {
    expect(cleanName("   ")).toBeNull();
  });
});
