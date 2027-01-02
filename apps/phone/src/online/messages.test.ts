import { describe, expect, it } from "vitest";
import { ERROR_TEXT, ENDED_TEXT } from "./messages";

const all = [...Object.values(ERROR_TEXT), ...Object.values(ENDED_TEXT)];

describe("message text", () => {
  it("has text for every error and every way a visit can end", () => {
    expect(Object.keys(ERROR_TEXT)).toHaveLength(19);
    expect(Object.keys(ENDED_TEXT)).toHaveLength(6);
    for (const text of all) expect(text.trim().length).toBeGreaterThan(0);
  });

  it("follows the house style: no exclamation marks and no em dashes", () => {
    for (const text of all) {
      expect(text).not.toContain("!");
      expect(text).not.toContain("\u2014");
    }
  });

  it("gives the unreachable message its agreed wording", () => {
    expect(ENDED_TEXT.unreachable).toBe("Can't reach online play. Check your connection. If that's fine, today's free limit may be used up, and it resets at midnight UTC.");
  });
});
