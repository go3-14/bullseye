/** The player's chat settings. Kept on this phone only. */
export interface ChatPrefs {
  /** Star out swearing in messages shown on this phone. On by default. */
  hideSwearing: boolean;
}

export const CHAT_KEY = "bullseye-chat-v1";
export const DEFAULT_CHAT_PREFS: ChatPrefs = { hideSwearing: true };

/** Reads the saved settings. Anything missing or unreadable falls back to the defaults. */
export function loadChatPrefs(storage: Pick<Storage, "getItem"> | null = safeStorage()): ChatPrefs {
  try {
    const raw = storage?.getItem(CHAT_KEY);
    if (!raw) return { ...DEFAULT_CHAT_PREFS };
    const v: unknown = JSON.parse(raw);
    const hideSwearing = typeof v === "object" && v !== null && "hideSwearing" in v ? (v as { hideSwearing: unknown }).hideSwearing : undefined;
    return { hideSwearing: typeof hideSwearing === "boolean" ? hideSwearing : DEFAULT_CHAT_PREFS.hideSwearing };
  } catch {
    return { ...DEFAULT_CHAT_PREFS };
  }
}

/** Saves the settings. Private windows and blocked storage just mean the choice is not remembered. */
export function saveChatPrefs(prefs: ChatPrefs, storage: Pick<Storage, "setItem"> | null = safeStorage()): void {
  try {
    storage?.setItem(CHAT_KEY, JSON.stringify(prefs));
  } catch {
    // Not remembered; the setting still applies for this visit.
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}
