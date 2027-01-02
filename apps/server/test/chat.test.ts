import { describe, expect, it } from "vitest";
import players from "../../phone/public/players.json";
import { screenChat, screenName } from "../src/chat";

const names = (players as unknown as { players: [string][] }).players.map((row) => row[0]);

describe("screenChat", () => {
  it("passes ordinary messages unchanged", () => {
    expect(screenChat("Well bowled, that's a Test hundred")).toEqual({ ok: true, text: "Well bowled, that's a Test hundred", masked: "Well bowled, that's a Test hundred" });
  });
  it("rejects a message that is not text", () => {
    expect(screenChat(42)).toEqual({ ok: false, code: "bad-message" });
    expect(screenChat("  \u200b\t ")).toEqual({ ok: false, code: "bad-message" });
  });
  it("strips zero-width and bidi characters and control codes", () => {
    expect(screenChat("hi\u200b there\u202e\u0007 mate")).toEqual({ ok: true, text: "hi there mate", masked: "hi there mate" });
  });
  it("limits stacked combining marks", () => {
    const r = screenChat("a" + "\u0301".repeat(60));
    expect(r.ok && [...r.text].length).toBe(2);
  });
  it("collapses whitespace", () => {
    expect(screenChat("  a \n\t b  ")).toEqual({ ok: true, text: "a b", masked: "a b" });
  });
  it("counts length after cleaning", () => {
    expect(screenChat("a".repeat(200)).ok).toBe(true);
    expect(screenChat("a".repeat(201))).toEqual({ ok: false, code: "chat-too-long" });
  });
});

const flagged = (text: string) => screenChat(text).ok;
describe("links", () => {
  it.each(["see http://x.y", "https://example.com/a", "www.cricket.org", "buy at foo.com", "foo dot com", "foo[.]com", "foo (dot) com", "join t.me/cricketgroup", "ping me at a@b.com", "call 9876543210", "+91 98765 43210", "name at gmail dot com", "bit.ly/abc", "discord.gg/x"])(
    "rejects %s",
    (text) => {
      expect(screenChat(text)).toEqual({ ok: false, code: "chat-link" });
    },
  );
  it.each(["20.5", "lol...ok", "ok.sure", "5/20", "12,400 Test runs", "2023 2024 2025", "Score 1,234,567"])("allows %s", (text) => {
    expect(flagged(text)).toBe(true);
  });
});

describe("slurs and swearing", () => {
  it.each(["you nigger", "go back paki", "chamar", "n i g g e r", "f4ggot", "nnniggger", "ＮＩＧＧＥＲ"])("rejects slur in %s", (text) => {
    expect(screenChat(text)).toEqual({ ok: false, code: "chat-slur" });
  });
  it("stars out ordinary swearing", () => {
    const r = screenChat("what a fucking shit bowl");
    expect(r).toEqual({ ok: true, text: "what a fucking shit bowl", masked: "what a ******* **** bowl" });
  });
  it("catches spelling tricks for swearing", () => {
    for (const t of ["f.u.c.k that", "f*ck that", "sh1t", "b1tch", "s h i t", "fuuuuck", "ass"]) {
      const r = screenChat(t);
      expect(r.ok && r.masked !== r.text).toBe(true);
    }
  });
  it("stars swearing in romanised Hindi", () => {
    const r = screenChat("kya bakwaas hai madarchod");
    expect(r.ok && r.masked.endsWith("*********")).toBe(true);
  });
  it.each(["Scunthorpe", "class", "assess", "cockburn", "Dickson", "Pujara", "bat first", "grass", "Cassius", "Dickinson"])("allows %s", (word) => {
    expect(flagged(word)).toBe(true);
    const r = screenChat(word);
    expect(r.ok && r.masked).toBe(word);
  });
  it("allows every cricketer name in players.json", () => {
    const bad = names.filter((n) => !screenChat(n).ok);
    expect(bad).toEqual([]);
    const starred = names.filter((n) => {
      const r = screenChat(n);
      return r.ok && r.masked !== n;
    });
    expect(starred).toEqual([]);
  }, 120_000);
});

describe("screenName", () => {
  it("keeps an ordinary name and trims it", () => {
    expect(screenName("  Virat  ")).toBe("Virat");
  });
  it("refuses slurs, swearing and links", () => {
    expect(screenName("nigger")).toBeNull();
    expect(screenName("fucking")).toBeNull();
    expect(screenName("foo.com")).toBeNull();
    expect(screenName("   ")).toBeNull();
    expect(screenName(null)).toBeNull();
  });
  it("allows every cricketer name in players.json", () => {
    expect(names.filter((n) => screenName(n) !== [...n].slice(0, 20).join("").trim())).toEqual([]);
  }, 120_000);
});
