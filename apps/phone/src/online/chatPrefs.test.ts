import { describe, expect, it } from "vitest";
import { CHAT_KEY, loadChatPrefs, saveChatPrefs } from "./chatPrefs";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("loadChatPrefs", () => {
  it("hides swearing when nothing is saved", () => {
    expect(loadChatPrefs(memory())).toEqual({ hideSwearing: true });
  });

  it("reads a saved choice to show swearing", () => {
    expect(loadChatPrefs(memory({ [CHAT_KEY]: '{"hideSwearing":false}' }))).toEqual({ hideSwearing: false });
  });

  it("falls back to hiding swearing when the saved value is broken", () => {
    expect(loadChatPrefs(memory({ [CHAT_KEY]: "not json" }))).toEqual({ hideSwearing: true });
    expect(loadChatPrefs(memory({ [CHAT_KEY]: '{"hideSwearing":"no"}' }))).toEqual({ hideSwearing: true });
    expect(loadChatPrefs(memory({ [CHAT_KEY]: "null" }))).toEqual({ hideSwearing: true });
  });

  it("falls back to the defaults when storage cannot be read", () => {
    const broken = { getItem: () => { throw new Error("blocked"); } };
    expect(loadChatPrefs(broken)).toEqual({ hideSwearing: true });
    expect(loadChatPrefs(null)).toEqual({ hideSwearing: true });
  });
});

describe("saveChatPrefs", () => {
  it("writes the choice under the chat key", () => {
    const store = memory();
    saveChatPrefs({ hideSwearing: false }, store);
    expect(store.data.get(CHAT_KEY)).toBe('{"hideSwearing":false}');
    expect(loadChatPrefs(store)).toEqual({ hideSwearing: false });
  });

  it("does not throw when storage refuses the write", () => {
    const blocked = { setItem: () => { throw new Error("quota"); } };
    expect(() => saveChatPrefs({ hideSwearing: true }, blocked)).not.toThrow();
  });
});
