# jspratt.dev

Personal homepage, built with Astro as a fully static site and served by an assets-only Cloudflare Worker.

## Develop

Needs the Node version in `.node-version`.

```sh
npm install
npm run dev     # local dev server
npm run check   # astro check (type-check)
npm run build   # static output in dist/
npm test        # builds the site and asserts on the output (CONTENT_DIR, BUILD_MODE tweak the build)
npm run check:links  # internal link check on dist/
npm run lhci    # Lighthouse CI on dist/ (build first)
npm run cards   # draw a share card for any Post that lacks one (-- --all redraws every card)
```

Each Post shares its own 1200×630 card from `public/cards/<slug>.png`. Run `npm run cards` after adding a Post and commit the image. The tests fail until you do.

## Games

The Games page at `/games/` lists every Game from `content/games.json` (slug, title, one-line description, listing image under `public/game-thumbs/`, Tags), and the Homepage's Games block shows the first three. Games are kept apart from the Projects in `content/projects.json`, which are code and work elsewhere. The header links to the Games page beside Writing.

Cactus Boats is an endless broadside shooter in `public/games/cactus-boats/`, served at `/games/cactus-boats/`, built the same way as Twenty Boats below (plain modules, `no-store`, a `?v=` cache key, preloaded modules). Its simulation is headless and seeded, tested in `tests/cactus-boats/`; `?seed=<number>` on its page fixes the sea. Its Plays and Finishes (always sunk) are logged like Twenty Boats'.

Watchtower is tower defense on a digital watch face in `public/games/watchtower/`, served at `/games/watchtower/` and built the same way. Bugs walk only the lit segments of the clock's digits, so the path changes every in-game minute. Its simulation is headless and deterministic, tested in `tests/watchtower/`; `?time=HHMM` on its page sets the clock at the start. Its Plays and Finishes (always `time-up`) are logged like Cactus Boats', and it has a Leaderboard too.

Twenty Boats is plain JavaScript modules in `public/games/twenty-boats/`, with no build step, served at `/games/twenty-boats/`. It moved here from the private `games-jspratt` repo, whose `games.jspratt.dev` is gone. `public/_headers` serves it with `Cache-Control: no-store`, so a deploy is live on the next load. Its imports also carry a `?v=` cache key (`grep -rn '2026-11-17-v2'`): bump them together on a release, as a second guard. The page preloads every module and data file, reading the list from the game's source. Its game-logic tests are in `tests/twenty-boats/`.

Each Game's page preloads its modules and data with `gamePreloads()` from `src/lib/game-preloads.ts`, which reads them from the Game's own source. The build checks in `tests/games.test.ts` run once per Game: page mounts the game, share card, imports and data built, the 300 KB budget, one `?v=` key, preloads, no site styles, and the event address. A new Game is picked up by adding its folder under `public/games/<name>/`, its page at `src/pages/games/<name>.astro` and its listing in `content/games.json`, then an entry in `games` in that test file for what's particular to it (entry module, extra preloads and files, how many data files, whether it has a `CACHE_BUST` constant, theme colours, event path). The checks fail until every folder in `public/games/` has an entry. A Game can be built unlisted first (`listed: false`, not in `games.json`): its page is then noindex and out of the sitemap, and off the Games page. Its game-logic tests go in `tests/<name>/`; add that folder to `npm test`.

## Deploy

Workers Builds deploys `main` to production and gives every other branch a preview URL. `wrangler.jsonc` serves `dist/`. A small Worker script (`worker/`) runs for every page, where it records each View, Play, Finish, Like, Interest and Click out as an Event in a D1 database (the private dashboard at `/stats/` charts them): see [docs/database.md](docs/database.md). The dashboard setup is in [docs/launch-checklist.md](docs/launch-checklist.md).

## License

The code is MIT. The writing and images are all rights reserved. See [LICENSE](LICENSE).
