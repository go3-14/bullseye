import { defineConfig } from "vitest/config";

// play-app/ has its own Vite + Vitest setup (run `npm test` inside it).
export default defineConfig({ test: { exclude: ["**/node_modules/**", "play-app/**"] } });
