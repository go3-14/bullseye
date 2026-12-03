/**
 * Name helpers for the phone game: common names from Wikidata labels and full
 * legal names from Wikipedia infoboxes (`fullname` / `birth_name`) or Wikidata
 * "birth name" (P1477).
 */

/** Strip a trailing disambiguator such as " (cricketer)" or " (cricketer, born 1988)". */
export function cleanLabel(label: string | null | undefined): string | null {
  if (!label) return null;
  const t = label.replace(/\s*\([^)]*\)\s*$/, "").replace(/\s+/g, " ").trim();
  return t.length >= 2 ? t : null;
}

/** Find a template parameter's raw value (handles nested templates and links). */
export function infoboxParam(wikitext: string, names: string[]): string | null {
  const start = wikitext.search(/\{\{\s*Infobox[ _]cricketer/i);
  if (start < 0) return null;
  // Walk to the end of the infobox, tracking {{ }} depth.
  let depth = 0, end = start;
  for (let i = start; i < wikitext.length - 1; i++) {
    const two = wikitext.slice(i, i + 2);
    if (two === "{{") { depth++; i++; continue; }
    if (two === "}}") { depth--; i++; if (depth === 0) { end = i + 1; break; } continue; }
  }
  const box = wikitext.slice(start, end);
  // Split into top-level "| key = value" parts.
  const parts: string[] = [];
  let d = 0, cur = "";
  for (let i = 2; i < box.length - 2; i++) {
    const two = box.slice(i, i + 2);
    if (two === "{{" || two === "[[") { d++; cur += two; i++; continue; }
    if (two === "}}" || two === "]]") { d--; cur += two; i++; continue; }
    if (box[i] === "|" && d === 0) { parts.push(cur); cur = ""; continue; }
    cur += box[i];
  }
  parts.push(cur);
  for (const p of parts) {
    const m = p.match(/^\s*([a-z_ ]+?)\s*=([\s\S]*)$/i);
    if (m && names.includes(m[1]!.trim().toLowerCase().replace(/ /g, "_"))) return m[2]!;
  }
  return null;
}

/** Turn a raw wikitext value into plain text, or null if nothing usable is left. */
export function cleanWikiValue(raw: string | null): string | null {
  if (!raw) return null;
  let t = raw
    .replace(/<ref[^>]*\/>/gi, "")
    .replace(/<ref[\s\S]*?<\/ref>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "");
  // {{nowrap|X}} and similar single-argument wrappers keep their text; other templates go.
  for (let i = 0; i < 5; i++) {
    t = t.replace(/\{\{\s*(?:nowrap|nobr|small|lang\|[a-z-]+)\s*\|([^{}]*)\}\}/gi, "$1").replace(/\{\{[^{}]*\}\}/g, "");
  }
  t = t
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'''?/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[,;:]+$/, "")
    .trim();
  // Keep only name-like text: letters (any script with Latin), spaces, dots, hyphens, apostrophes.
  if (t.length < 3 || t.length > 80 || !/^[\p{L}][\p{L}\p{M} .'’-]*$/u.test(t)) return null;
  return t;
}

/** Full legal name from an article's wikitext, if its cricketer infobox has one. */
export function legalNameFromWikitext(wikitext: string): string | null {
  return cleanWikiValue(infoboxParam(wikitext, ["fullname", "full_name", "birth_name"]));
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}]/gu, "");

/**
 * Pick names for a player. The display name is the common name if known,
 * else the scorecard name. The legal name is kept only if it adds something
 * (not identical to the display name).
 */
export function pickNames(scorecard: string, commonLabel: string | null, legal: string | null): { name: string; legal: string | null } {
  const name = cleanLabel(commonLabel) ?? scorecard;
  const full = legal && norm(legal) !== norm(name) ? legal : null;
  return { name, legal: full };
}
