import type { StatType } from "./types";

export const STAT_LABEL: Record<StatType, string> = {
  runs: "International runs",
  wickets: "International wickets",
};

export const formatNumber = (n: number): string => n.toLocaleString("en-GB");

/** Join codes avoid look-alike characters (no 0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateJoinCode(random: (max: number) => number, length = 6): string {
  let out = "";
  for (let i = 0; i < length; i++) out += CODE_ALPHABET[random(CODE_ALPHABET.length)]!;
  return out;
}

export const normaliseCode = (code: string): string => code.trim().toUpperCase();

export const isValidCode = (code: string): boolean => /^[A-Z0-9]{6}$/.test(code);

/**
 * Parse a user-entered guess such as "27,000" or "27 000". Returns null unless
 * it is a whole, non-negative number within a sane bound.
 */
export function parseGuess(input: string, max = 1_000_000): number | null {
  const cleaned = input.replace(/[,\s_]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isSafeInteger(n) && n <= max ? n : null;
}
