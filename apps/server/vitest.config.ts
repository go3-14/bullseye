import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";
import { cloudflareTest } from "@cloudflare/vitest-pool-workers";

export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "./wrangler.jsonc" },
      miniflare: {
        bindings: {
          PLAYERS_URL: "https://players.test/players.json",
        },
      },
    }),
  ],
  resolve: {
    // obscenity's ESM wrapper does not load under the Workers test runner; use its CJS build here.
    alias: { obscenity: createRequire(import.meta.url).resolve("obscenity") },
  },
  test: {
    setupFiles: ["./test/setup.ts"],
  },
});
