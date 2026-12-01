// Ship the player list next to index.html: the page fetches "players.json" by relative path.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public", { recursive: true });
copyFileSync("../play/players.json", "public/players.json");
console.log("Copied ../play/players.json to public/");
