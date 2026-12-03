import type { Pick } from "./types";

/** The film's Letterboxd page where a lookup gave it, else a Letterboxd search for the title. */
export function letterboxdUrl(p: Pick): string {
  if (p.link) return p.link;
  const title = p.name.replace(/ \(\d{4}\)$/, "");
  return `https://letterboxd.com/search/films/${encodeURIComponent(title)}/`;
}
