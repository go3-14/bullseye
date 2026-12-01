import { describe, expect, it } from "vitest";
import { generateJoinCode, isValidCode, normaliseCode, parseGuess } from "./format";

describe("parseGuess", () => {
  it("accepts plain and formatted whole numbers", () => {
    expect(parseGuess("27000")).toBe(27000);
    expect(parseGuess(" 27,000 ")).toBe(27000);
    expect(parseGuess("0")).toBe(0);
  });
  it("rejects negatives, decimals, text and oversize values", () => {
    for (const bad of ["-5", "1.5", "abc", "", "12k", "99999999"]) {
      expect(parseGuess(bad)).toBeNull();
    }
  });
});

describe("join codes", () => {
  it("generates 6 characters without look-alikes", () => {
    const code = generateJoinCode((max) => Math.floor(Math.random() * max));
    expect(code).toHaveLength(6);
    expect(code).not.toMatch(/[01OIL]/);
    expect(isValidCode(code)).toBe(true);
  });
  it("normalises case and whitespace", () => {
    expect(normaliseCode(" ab3d9z ")).toBe("AB3D9Z");
    expect(isValidCode("abc")).toBe(false);
  });
});
