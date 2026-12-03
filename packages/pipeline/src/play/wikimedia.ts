/** Shared by the Wikipedia and Wikidata fetch scripts. */

/** Identifies the project with its public repository as contact, as Wikimedia asks of automated clients. */
export const UA = "cricket-game-personal/0.1 (https://github.com/go3-14/cricket-game)";
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The site kept refusing; stop, and let a later run continue from the cache. */
export class Refused extends Error {}
