// @ts-check
import { defineConfig } from "astro/config";
import sitemap from "@astrojs/sitemap";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

// A Game's page is in the sitemap once it's listed in games.json; before that
// it's unlisted, reached only by its address (src/pages/games/<name>.astro).
const gamesFile = resolve(process.env.CONTENT_DIR ?? "content", "games.json");
const listedGames = new Set(
  existsSync(gamesFile) ? JSON.parse(readFileSync(gamesFile, "utf8")).map((/** @type {{ slug: string }} */ g) => `/games/${g.slug}/`) : [],
);
const unlistedGame = (/** @type {string} */ path) => /^\/games\/[^/]+\/$/.test(path) && !listedGames.has(path);

export default defineConfig({
  site: "https://jspratt.dev",
  output: "static",
  // Tests give each build its own cache so builds of different fixtures can run at once.
  ...(process.env.ASTRO_CACHE_DIR && { cacheDir: process.env.ASTRO_CACHE_DIR }),
  trailingSlash: "always",
  // /out/<name>/ pages are Click out redirects, not pages of the site.
  integrations: [
    sitemap({
      filter: (page) => {
        const path = new URL(page).pathname;
        return !path.startsWith("/out/") && !unlistedGame(path);
      },
    }),
  ],
  // Code colours come from --astro-code-* tokens in global.css, so they are contrast-checked.
  markdown: { shikiConfig: { theme: "css-variables" } },
});
