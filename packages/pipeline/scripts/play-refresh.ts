/**
 * Refresh current players' career figures from ESPNcricinfo, on YOUR OWN computer
 * (Cricinfo blocks cloud servers). For personal use only; respect the site's terms.
 *
 *   npm run play:refresh                 # all current full-member players (about 25 to 40 minutes)
 *   npm run play:refresh -- --limit 50   # try a few first
 *
 * Steps:
 *   1. List current full-member players (data/current-players.csv).
 *   2. Probe one page (Virat Kohli). Stops if the page can't be read, and says what to send back.
 *   3. Scrape every player, one at a time with a pause. Safe to stop with Ctrl+C and run again:
 *      fetched pages are cached in data/cache and skipped next time.
 *   4. Rebuild apps/phone/public/players.json with the verified figures.
 */
import { spawnSync } from "node:child_process";
import { buildCurrentList } from "./play-list";

function tsx(args: string[]): number {
  const r = spawnSync("npx", ["tsx", ...args], { stdio: "inherit", shell: process.platform === "win32" });
  return r.status ?? 1;
}

async function main() {
  const argv = process.argv.slice(2);
  const forward: string[] = [];
  let idsFile: string | undefined;
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i]!;
    if (k === "--ids-file") idsFile = argv[++i];
    else if (k === "--limit" || k === "--refresh-older-than") forward.push(k, argv[++i] ?? "");
    else throw new Error(`Unknown argument: ${k}`);
  }

  console.log("\n== Step 1 of 4: listing current players ==");
  const file = idsFile ?? (await buildCurrentList()).out;

  console.log("\n== Step 2 of 4: checking that Cricinfo pages can be read ==");
  if (tsx(["scripts/scrape.ts", "--probe", "253802"]) !== 0) {
    console.error(
      "\nStopped: the test page could not be fetched or read.\n" +
        "- If it says HTTP 403 or 429, Cricinfo is refusing automated requests from this network. Try again later or from another network.\n" +
        "- If it fetched the page but parsing was incomplete, copy the output above (not the HTML file) and send it to Claude to fix the parser.",
    );
    process.exit(1);
  }

  console.log("\n== Step 3 of 4: fetching every player (polite pace; Ctrl+C is safe) ==");
  const code = tsx(["scripts/scrape.ts", "--ids-file", file, ...forward]);
  if (code !== 0) console.warn("\nThe scrape stopped early. Players fetched so far are kept; run `npm run play:refresh` again later to continue.");

  console.log("\n== Step 4 of 4: rebuilding apps/phone/public/players.json ==");
  if (tsx(["scripts/build-play-data.ts"]) !== 0) process.exit(1);

  console.log(
    "\nDone. To put the new figures in the game, commit and push apps/phone/public/players.json:\n" +
      "  git add apps/phone/public/players.json && git commit -m \"data: refresh player figures from Cricinfo\" && git push\n" +
      "GitHub Pages republishes the game a minute or two after the push.",
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
