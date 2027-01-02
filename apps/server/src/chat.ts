import {
  DataSet,
  RegExpMatcher,
  parseRawPattern,
  resolveConfusablesTransformer,
  resolveLeetSpeakTransformer,
  toAsciiLowerCaseTransformer,
} from "obscenity";
import { MAX_CHAT, MAX_NAME } from "@cricket/shared";

type Kind = "slur" | "swear";
export type ChatScreen =
  | { ok: true; text: string; masked: string }
  | { ok: false; code: "chat-link" | "chat-slur" | "chat-too-long" | "bad-message" };

/** Always rejected: racial, caste, homophobic, transphobic and ableist hate terms. */
const SLURS = [
  "nigger", "nigga", "faggot", "negro", "chink", "gook", "spic", "wetback", "coon", "paki", "towelhead", "raghead",
  "kike", "jap", "darkie", "dyke", "fag", "tranny", "shemale", "retard", "spastic", "mongoloid",
  "chamar", "chamaar", "bhangi", "chuhra", "chudra", "dhed", "kallu", "katua", "katwa",
];
/** Spellings that are ordinary words or names, never flagged. Checked on the word as typed. */
const ALLOWED = new Set(["niger", "fagg"]);

/** Starred out in the masked text. English swearing, then common romanised Hindi and Urdu swearing. */
const SWEARS = [
  "fuck", "shit", "bitch", "bastard", "ass", "asshole", "arse", "cunt", "pussy", "twat", "wank",
  "piss", "prick", "whore", "slut", "bollocks", "rape",
  "madarchod", "bhenchod", "behenchod", "chutiya", "chutiye", "gaand", "gandu",
  "lund", "randi", "harami", "kutta", "kutte", "kutti", "kamina", "saala", "saali", "lodu", "loda", "lauda",
  "bsdk", "chod", "chodu", "motherfucker", "bullshit",
];

/** Endings allowed after a whole word, e.g. "fucking", "bitches". Short ones only, so names are not caught. */
const SUFFIXES = ["", "s", "es", "ed", "er", "ers", "ing", "ish", "head", "heads"];

const TLDS = [
  "com", "net", "org", "io", "gg", "co", "me", "ly", "tv", "uk", "us", "app", "xyz", "info", "biz", "site",
  "online", "link", "click", "cc", "ru", "cn", "de", "fr", "ai", "sh", "pro", "club", "shop", "store", "bet",
  "casino", "news", "edu", "gov", "eu", "au", "ca", "jp", "nl",
].join("|");
const DOMAIN = new RegExp(`(?<![a-z0-9-])[a-z0-9-]+(?:\\.[a-z0-9-]+)*\\.(?:${TLDS})(?![a-z0-9-])`, "i");
/** Dotted forms written out: "foo [.] com", "foo dot com", "foo (dot) com", "foo . com". */
const SPELLED_DOMAIN = new RegExp(
  `[a-z0-9-]\\s*(?:\\[\\.\\]|\\(\\.\\)|\\{\\.\\}|\\[dot\\]|\\(dot\\)|\\s+dot\\s+|\\s+\\.\\s+)\\s*(?:${TLDS})(?![a-z0-9-])`,
  "i",
);
const WEB_PREFIX = /\b(?:https?|ftp):\/\/|\bwww\./i;
const PHONE_CANDIDATE = /\+?\d[\d\s().-]{5,}\d/g;

/** A word: letters, digits and marks, with the symbols people use to dodge filters inside it. */
const WORD = /[\p{L}\p{N}\p{M}](?:[\p{L}\p{N}\p{M}*@$!_]|[.'’-](?=[\p{L}\p{N}]))*/gu;

const { matcher, dataset } = buildMatcher();

export function screenChat(text: unknown): ChatScreen {
  if (typeof text !== "string") return { ok: false, code: "bad-message" };
  const cleaned = clean(text);
  if (!cleaned) return { ok: false, code: "bad-message" };
  if ([...cleaned].length > MAX_CHAT) return { ok: false, code: "chat-too-long" };
  if (hasLink(cleaned)) return { ok: false, code: "chat-link" };
  const { slur, masked } = scan(cleaned);
  if (slur) return { ok: false, code: "chat-slur" };
  return { ok: true, text: cleaned, masked };
}

/** A display name, or null when it cannot be used (slur, swearing or link). */
export function screenName(name: unknown): string | null {
  if (typeof name !== "string") return null;
  const short = [...clean(name)].slice(0, MAX_NAME).join("").trim();
  if (!short || hasLink(short)) return null;
  const { slur, masked } = scan(short);
  if (slur || masked !== short) return null;
  return short;
}

function clean(raw: string): string {
  return raw
    .normalize("NFKC")
    .replace(/\s/gu, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cs}\p{Cn}]/gu, "")
    .replace(/(\P{M}\p{M})\p{M}+/gu, "$1")
    .replace(/ +/g, " ")
    .trim();
}

function hasLink(text: string): boolean {
  if (WEB_PREFIX.test(text) || /\S@\S/.test(text)) return true;
  if (DOMAIN.test(text) || SPELLED_DOMAIN.test(text)) return true;
  for (const m of text.matchAll(PHONE_CANDIDATE)) {
    const digits = m[0].replace(/\D/g, "").length;
    if (digits >= 10 && /\d{5}/.test(m[0])) return true;
  }
  return false;
}

interface Span {
  start: number;
  end: number;
}

/** Finds slurs and swearing in the text, and returns it with swearing starred out. */
function scan(text: string): { slur: boolean; masked: string } {
  const words = [...text.matchAll(WORD)].map((m) => ({ start: m.index, end: m.index + m[0].length, text: m[0] }));
  const spans: Span[] = [];
  let slur = false;
  const check = (s: Span, value: string) => {
    const kinds = classify(candidates(value));
    if (kinds.has("slur")) slur = true;
    if (kinds.has("swear")) spans.push(s);
  };
  for (const w of words) check(w, w.text);

  // Letters spelled out with gaps, e.g. "s h i t": the run is checked as one word.
  for (let i = 0; i < words.length; ) {
    let j = i;
    while (j + 1 < words.length && isSingle(words[j]!) && isSingle(words[j + 1]!)) j++;
    if (j > i) {
      const run = words.slice(i, j + 1);
      check({ start: run[0]!.start, end: run[run.length - 1]!.end }, run.map((w) => w.text).join(""));
    }
    i = j + 1;
  }
  return { slur, masked: mask(text, spans) };
}

function isSingle(w: { text: string }): boolean {
  return w.text.replace(/[^\p{L}\p{N}]/gu, "").length === 1;
}

/**
 * Spellings of a word to test: with the symbol substitutions people use (`*` can stand for any vowel),
 * and with repeated letters squeezed. Empty when the word is on the allowed list.
 */
function candidates(word: string): string[] {
  const base = word.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
  const out = new Set<string>();
  for (const fill of ["", "u", "i", "a", "o", "e"]) {
    const spelled = base.replace(/\*/g, fill).replace(/@/g, "a").replace(/\$/g, "s").replace(/!/g, "i");
    const letters = spelled.replace(/[^\p{L}\p{N}]/gu, "");
    if (!letters) continue;
    if (ALLOWED.has(letters)) return [];
    out.add(letters);
    out.add(squeeze(letters));
  }
  return [...out];
}

function classify(values: string[]): Set<Kind> {
  const kinds = new Set<Kind>();
  for (const value of values) {
    for (const match of matcher.getAllMatches(value)) {
      const kind = dataset.getPayloadWithPhraseMetadata(match).phraseMetadata?.kind;
      if (kind) kinds.add(kind);
    }
  }
  return kinds;
}

function mask(text: string, spans: Span[]): string {
  if (spans.length === 0) return text;
  const sorted = [...spans].sort((a, b) => a.start - b.start);
  let out = "";
  let at = 0;
  for (const s of sorted) {
    if (s.start < at) {
      if (s.end > at) out += "*".repeat([...text.slice(at, s.end)].length);
      at = Math.max(at, s.end);
      continue;
    }
    out += text.slice(at, s.start) + "*".repeat([...text.slice(s.start, s.end)].length);
    at = s.end;
  }
  return out + text.slice(at);
}

/** Repeated letters squeezed to one: "niggger" and "fuuuck" match the plain words. */
function squeeze(word: string): string {
  return word.replace(/(.)\1+/gu, "$1");
}

/**
 * Whole-word patterns for each listed word, with its common endings. A squeezed form is added only when
 * it is long enough that no ordinary word is squeezed into it ("ass" would squeeze to "as").
 */
function buildMatcher() {
  const dataset = new DataSet<{ kind: Kind }>();
  const add = (kind: Kind, word: string) => {
    const forms = new Set([word, squeeze(word)]);
    if (squeeze(word).length < 4) forms.delete(squeeze(word));
    dataset.addPhrase((p) => {
      p.setMetadata({ kind });
      for (const form of forms) for (const suffix of SUFFIXES) p.addPattern(parseRawPattern(`|${form}${suffix}|`));
      return p;
    });
  };
  for (const word of SLURS) add("slur", word);
  for (const word of SWEARS) add("swear", word);

  const matcher = new RegExpMatcher({
    ...dataset.build(),
    blacklistMatcherTransformers: [
      resolveConfusablesTransformer(),
      resolveLeetSpeakTransformer(),
      toAsciiLowerCaseTransformer(),
    ],
  });
  return { matcher, dataset };
}
