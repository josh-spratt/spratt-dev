# Database

Events, the owner's Visitors and the Leaderboard are kept in a Cloudflare D1 database called `spratt-dev`, bound to the Worker as `DB`. The schema lives in `migrations/`.

Every page of the site (`/`, `/games/`, `/writing/*`, each Game's page), a Game's event and Leaderboard addresses, `/out/*` and `/stats*` (`run_worker_first` in `wrangler.jsonc`) run the Worker script (`worker/index.ts`). Every other path (CSS, images, a Game's files) is served straight from `dist/`. A test checks that every built page is on the list, so a new page that isn't fails `npm test`.

## Events

Since 2026-11, the Worker records every View, Play, Finish, Like, Interest and Click out as one row in `events` (see `GLOSSARY.md`), all in the same shape: `kind`, `path` (the page), `created_at`, its source (`ref`, `referrer`), its `visitor`, `is_me`, and for some kinds `game`, `ending`, `survived` or `target`. Everything the site counts is read from them: a Post's "Read N times" and Like count, and the dashboard at `/stats/`.

History from before Events (Post Views from 2026-11-15, a Game's Views, Plays and Finishes from 2026-11-18) was copied in by `migrations/0009_events_cutover.sql`, with no Visitor id, so Visitor counts start on 2026-11-26. Post Views from before 2026-11-15 and Likes from before Events were only ever totals, so they weren't copied, and those Posts' counts went down at the cutover.

- **View**: a browser navigation (`Sec-Fetch-Mode: navigate`, GET) to any page on `jspratt.dev`, answered with the page (200) or the browser's cached copy (304). A user agent on the short `BOT_AGENTS` list in `worker/stats.ts` (link previews, uptime checkers, headless browsers), or none at all, isn't a View; add to the list when a bot shows up in the Events. `?liked` and `?interested` (the redirects back after a form) aren't Views. On a Game's page `game` is set too.
- **Play** and **Finish**: each report the game sends to `/games/<name>/event`, with its own `ref` and `referrer` (cleaned like a View's), and `game`, `ending`, `survived`. `path` is the Game's page.
- **Like** and **Interest**: each accepted form POST (below). They take the source of this Visitor's latest View of the Post.
- **Click out**: the Homepage's Projects and the header Links point at `/out/<name>/` (e.g. `/out/github/`, `/out/marinaradb/`). The Worker records the Click out, with `path` the page it was clicked on (from `Referer`; the `/out/` address itself when there's none), `target` the name and the source of this Visitor's latest View of that page, then answers 302 to the real address. Names come from `/out/links.json`, which the build writes from `site.json`'s Links and `projects.json` (a Project's name is its title, lowercased to letters, digits and dashes), so only those addresses can be reached and any other name is the 404 page. The build also writes a plain `/out/<name>/` page that goes on to the address, which is what `astro dev` and the link checkers see.

Only the live hostname records Events; previews and local runs serve pages and redirect Click outs without writing. An Event is the owner's (`is_me = 1`) when its Visitor is in `owner_visitors` (below). Most Events are written after the response is sent, so a failed one never changes what a reader sees. Two are written before it: a Post's View, in the same D1 batch that reads the Post's counts, so the count a reader sees includes their own View; and a Like or Interest, so the cookie is only set once it's recorded.

### The Visitor cookie

So the site can count daily, weekly and monthly active Visitors (distinct `visitor` with an Event in the last 1, 7 or 30 days), the Worker gives each browser a random id (a UUID) in a `visitor` cookie: `HttpOnly; Secure; SameSite=Lax; Path=/`, 400 days, set the first time the browser has an Event on the live site and never renewed. Every Event records it. It says nothing about who the person is, and no IP is ever stored. Why a cookie and not a hash: `docs/adr/0001-first-party-visitor-cookie.md`. The public page at `/privacy/` ("How this site counts visits", linked from every page's footer) explains all this in plain words; change it whenever what's recorded changes.

Events are kept for good, but a Visitor id isn't: a cron trigger (`triggers.crons` in `wrangler.jsonc`, daily at 03:17 UTC) runs the Worker's `scheduled` handler, which sets `visitor` to NULL on every Event older than 13 months. The Event stays, so the counts don't change; it just can't be tied to the browser's other Events any more. Free plans include cron triggers. To run it by hand, use the same `UPDATE`:

```sh
npx wrangler d1 execute spratt-dev --remote --command "UPDATE events SET visitor = NULL WHERE visitor IS NOT NULL AND created_at < datetime('now', '-13 months')"
```

### The owner's Visitors

`owner_visitors` holds the Visitor id of every browser that has opened `/stats/` through Cloudflare Access (below). Opening it adds the browser's id (giving it one first if it has none), and flags that Visitor's Events so far `is_me = 1`. Every later Event from that Visitor, and its Leaderboard runs, are flagged when they're written. The dashboard also leaves out any Event whose Visitor is in `owner_visitors`, flagged or not. These ids are the owner's own browsers, so they aren't stripped after 13 months.

Count active Visitors, leaving yours out:

```sh
npx wrangler d1 execute spratt-dev --remote --command "SELECT COUNT(DISTINCT CASE WHEN created_at >= datetime('now', '-1 day') THEN visitor END) AS dau, COUNT(DISTINCT CASE WHEN created_at >= datetime('now', '-7 days') THEN visitor END) AS wau, COUNT(DISTINCT visitor) AS mau FROM events WHERE created_at >= datetime('now', '-30 days') AND is_me = 0"
```

Views by page and source this month:

```sh
npx wrangler d1 execute spratt-dev --remote --command "SELECT path, COALESCE(ref, referrer, 'direct') AS source, COUNT(*) AS views FROM events WHERE kind = 'view' AND is_me = 0 AND created_at >= datetime('now', '-30 days') GROUP BY path, source ORDER BY views DESC LIMIT 50"
```

## Posts

A Post's page gets " · Read N times" written into its `[data-stats]` placeholder (its View Events that aren't the owner's, as on the dashboard) and its Like count into the Like button (every Like Event). The page is `no-store`, since the counts change.

## Your own Views

Open `https://jspratt.dev/stats/` once in each browser you use, phone included, and sign in to Access. That marks the browser as yours (see "The owner's Visitors" above): its Events are still recorded, with `is_me = 1`, but left out of "Read N times" and the dashboard. Clearing cookies gives the browser a new Visitor id; open `/stats/` again. Cloudflare Web Analytics doesn't know about any of this.

## Tagging shared links

Add `?ref=<where>` when sharing a Post, e.g. `https://jspratt.dev/writing/the-graveyard/?ref=bluesky`. Many apps (Slack, Discord, most phone apps) send no referrer, so without a tag those Views show as `direct`. Tags are lowercased and cut to 40 characters of `a-z 0-9 . _ -`.

## Likes and Interest

A Like is a plain form POST to `/writing/<slug>/like`. The Worker:

1. refuses it unless `Origin` matches the site, and 404s for a slug that isn't a Post
2. records a Like Event and sets a `liked=1` cookie scoped to that Post's path
3. redirects back to `/writing/<slug>/?liked`, which isn't counted as a new View

A browser that already has the cookie can't like the Post again. Clearing cookies resets that, which is fine for a personal site.

Interest works the same way at `/writing/<slug>/interest`, with two differences. Nobody but the owner sees a count, and the `interested=1` cookie is scoped to `/writing/`, so a browser answers once across all Posts. A browser with the cookie sees a thank-you in place of the question on every Post.

Branch previews read the live counts but never write them. If D1 fails, the static page is served unchanged.

## Games

Twenty Boats (`/games/twenty-boats/`), Cactus Boats (`/games/cactus-boats/`) and Watchtower (`/games/watchtower/`) record their page's Views, Plays and Finishes as Events, with the same source and owner rules as Posts. Cactus Boats reports a `play` each time you set sail and a `finish` with ending `sunk` and `survived: false` each time you're sunk; Watchtower a `play` when a Play's first Wave starts and a `finish` with ending `time-up` and `survived: false` at TIME UP:

- `view`: a browser navigation to the game's page on `jspratt.dev` is a View, like any page's. The page is served as built.
- `play`: the game's `play.js` POSTs `{ "event": "play" }` to `/games/twenty-boats/event` when a run starts (a Draw, or Live this night again).
- `finish`: it POSTs `{ "event": "finish", "ending": "boat-7", "survived": true }` once when that run reaches its Ending.

Each report carries the page's `?ref=` tag and `document.referrer`, which the Worker cleans the same way as a View's (tag rules above, hostname only), so a Play has the same source as the View it came from. The Worker refuses a report from another site, answers 204 and writes nothing off the live hostname, and stores no IP or address: an Event is the Game, the kind, the Ending, the time, the source, the Visitor and `is_me`. Someone could POST fake reports from the page's own origin; for a personal site that's fine.

To record another Game, add its name to `GAMES` in `worker/stats.ts` and its title to `GAME_TITLES` in `worker/dashboard.ts`, its page and `event` address to `run_worker_first`, and an `onEvent` hook like Twenty Boats'.

## Leaderboard

Cactus Boats and Watchtower each keep a global Leaderboard in `scores`, one row per Play that asked to be scored, told apart by `game`. Both work the same way; Cactus Boats is described here, and Watchtower's differences follow. The game's starter (`public/games/cactus-boats/play.js`) backs its `leaderboard` option with three addresses, so the game itself never knows URLs:

- `POST /games/cactus-boats/start` with `{ ref, referrer }` → `{ "run": 42 }`. The Worker adds a row stamped with `started_at` and the Play's source, cleaned like a Play's. Off the live hostname, or if D1 fails, it answers `{ "run": null }` and writes nothing, and the game shows the board as read-only.
- `POST /games/cactus-boats/score` with `{ run, initials, survivedMs, sinks, score }` → `{ rank, top }`. The Worker fills in that run's row: `submitted_at`, the Initials (exactly three letters, uppercased), the time, the sinks, and its own `scoreOf(survivedMs, sinks)` from the game's `score.js`. It answers 400 for a Score that doesn't match, a run it never handed out, or a malformed body; 403 off the live hostname; 503 if D1 fails.
- `GET /games/cactus-boats/scores` → `{ "top": [{ initials, score, survivedMs, sinks, at }] }`, the top 10. Every host reads the live board, previews too, cached for 10 seconds. If D1 fails it answers an empty board with `"unavailable": true`.

The board is the highest Scores first, the earlier run winning a tie. Only submitted rows are on it; a Play that didn't make the board, or was skipped, leaves a row with only `started_at` and its source.

The two POSTs refuse another Origin (403), anything but POST (405) and a body over 512 bytes (413). A row stores no IP, address or browser id; a run from one of the owner's Visitors (`owner_visitors`) sets `is_me = 1`, but the owner's Scores still show on the board.

### Plausibility checks

To stop the casual cheats, `score` also refuses a Score with a 400 and writes nothing when:

- the Initials are on a small blocklist of rude three-letter words (`RUDE_INITIALS` in `worker/stats.ts`);
- the Score isn't `scoreOf(survivedMs, sinks)`;
- the run has already been scored: one Score per Play;
- the run started more than 3 hours ago (`RUN_MAX_AGE_HOURS`);
- `survivedMs` is more than the wall-clock time since the run's `started_at`, plus 5 seconds (`CLOCK_ALLOWANCE_MS`) to cover the `start` request's round trip and the second-precision stamp. The clock is D1's, the same one that stamped `started_at`;
- `sinks` is more than the game's spawner could have sent in `survivedMs` (`maxSpawnedBy` in `public/games/cactus-boats/spawn.js`). The Worker imports that same function, so the cap and the game can't drift, and a test checks that they agree.

The run checks are part of the `UPDATE` itself, so two Scores sent at the same moment for one run can't both land. The game shows a refused Score as "not accepted" and carries on.

### Watchtower

Watchtower's starter (`public/games/watchtower/play.js`) backs the same three addresses under `/games/watchtower/`. Its run starts when a Play's first Wave does, and its Score goes in at TIME UP:

- `POST /games/watchtower/score` with `{ run, initials, waves, kills, minutes, score }`: Waves cleared, bugs squashed, and minutes the watch counted. The Worker stores its own `scoreOf(waves, kills)` from `public/games/watchtower/score.js` (100 a Wave, 10 a bug), `waves` and `kills` in their own columns (migration 0010), and the minutes as `survived_ms` at 6 real seconds each, so the wall-clock check above applies unchanged. `sinks` stays NULL.
- `GET /games/watchtower/scores` → `{ "top": [{ initials, score, waves, kills, minutes, at }] }`.

Instead of the sink cap, it refuses a Score whose kills don't fit the Waves (`killRange` in `public/games/watchtower/waves.js`: every bug of a cleared Wave was squashed or got out, at most 9 got out before the last Wave and at least 10 in all), or whose minutes are fewer than those Waves take to send their bugs (`minMinutes`). `waves.js` holds the game's own `waveOf`, which `sim.js` plays, so the checks and the game can't drift. Over 200 Waves is refused outright. The run id comes from `scores`, not from a Play.

A very long Watchtower Play can outlast `RUN_MAX_AGE_HOURS`: Wave 45 takes about 2 hours of Waves alone.

These checks stop hand-edited requests and replayed runs. They don't stop someone scripting a plausible Score from the page's own origin: start a run, wait, then send a time and sink count that fit. For a personal site that's accepted, as it is for Plays. If it happens, remove the Score by hand (below).

Read the board, the owner's included:

```sh
npx wrangler d1 execute spratt-dev --remote --command "SELECT id, initials, score, survived_ms, sinks, submitted_at, is_me FROM scores WHERE game = 'cactus-boats' AND submitted_at IS NOT NULL ORDER BY score DESC, id LIMIT 20"
```

Remove a Score by hand (rude Initials, an impossible Score), by its `id` from the query above. The row's start goes too, which is fine:

```sh
npx wrangler d1 execute spratt-dev --remote --command "DELETE FROM scores WHERE id = 42"
```

A browser that read the board just before may show it for up to 10 seconds more.

## One-time setup

- [ ] `npx wrangler login`, then `npx wrangler d1 create spratt-dev`.
- [ ] Paste the `database_id` it prints into `wrangler.jsonc`, replacing the all-zero placeholder. The id isn't a secret.
- [ ] `npx wrangler d1 migrations apply spratt-dev --remote`.
- [ ] After the first deploy, open a live Post twice in a browser and check its "Read N times" goes up.

## Adding a migration

Add the next numbered `.sql` file to `migrations/`. Run `npx wrangler d1 migrations apply spratt-dev --remote` **before** merging the PR that uses it, because the deploy from `main` expects the new schema to already be there. Every migration should be safe to run while the old code is still live, e.g. adding a column with a default.

The one exception so far is `0009_events_cutover.sql`, which drops the tables the Worker before it still wrote. It was applied right **after** its PR deployed: the new Worker only reads `events`, so it runs fine on the old schema, and during the minute or so before the migration, Posts showed only their counts since Events began. Events written in that minute are kept, since the copy only takes old rows from before 2026-11-26 00:39 UTC.

## The dashboard

`https://jspratt.dev/stats/` is the one place to read the counts. The Worker renders it straight from `events` on each load, with no client script, and it reads fine on a phone. It shows six things, leaving your own Events out:

1. **Active Visitors**: daily, weekly and monthly (distinct Visitors with an Event in the last 24 hours, 7 days and 30 days, rolling from now), and the three as lines over the window, one point per UTC day.
2. **Views** by page and by source.
3. **New and returning Visitors**: of the Visitors in the window, those whose first Event is in it, and those who had one before it.
4. **Games**: per Game, Plays, Finishes, the Visitors who played, and Plays per Visitor (Plays over those Visitors).
5. **Posts**: Likes and Interest per Post.
6. **Click outs** by target.

The window is 7, 30, 90 or 365 UTC days including today (`?days=7`; 30 by default), and `?me` (**Include me**) puts your own Events back in. Post titles come from `/stats/posts.json`, which the build writes; the Worker reads it from the assets and never serves it.

### Cloudflare Access

The page sits behind a free Cloudflare Zero Trust Access application on `jspratt.dev/stats*`, so Cloudflare signs you in before the request reaches the Worker (`docs/adr/0002-cloudflare-access-for-stats.md`). Access adds a signed JWT in the `Cf-Access-Jwt-Assertion` header, and the Worker checks it too (`worker/access.ts`): signed with RS256 by one of the team's keys at `https://<team>.cloudflareaccess.com/cdn-cgi/access/certs` (fetched at most once an hour), issued by the team, for this application's AUD, and in date. Without a valid one, `/stats/` and everything under it is the ordinary 404 page.

It fails closed. The Worker needs two secrets, `ACCESS_TEAM_DOMAIN` (e.g. `jspratt.cloudflareaccess.com`) and `ACCESS_AUD` (the application's Application Audience tag). With either missing or blank, as on branch previews and local runs, nothing opens, whatever headers the request carries. Setup steps are in `docs/launch-checklist.md` (Cloudflare Access).

- To sign in on a new browser, open `https://jspratt.dev/stats/` and sign in to Access. That browser is then marked as yours.
- To let in another browser or person, change the Access policy, not the code.
- If Cloudflare rotates the signing keys, nothing to do: the Worker fetches the new ones when it sees a key id it hasn't got.
- If the AUD changes (the application was recreated), `npx wrangler secret put ACCESS_AUD` again.

Locally, put `ACCESS_TEAM_DOMAIN=...` and `ACCESS_AUD=...` in `.dev.vars` (gitignored) to try it, but `wrangler dev` has no Access in front of it, so a real JWT has to be pasted into the header by hand. The tests stand in for Access with their own key (`tests/worker.test.ts`).

## Reading the counts

The dashboard at `/stats/` is the place to read them. For anything it doesn't show, query `events` directly, e.g. the Endings reached:

```sh
npx wrangler d1 execute spratt-dev --remote --command "SELECT game, ending, survived, COUNT(*) AS finishes FROM events WHERE kind = 'finish' AND is_me = 0 GROUP BY game, ending, survived ORDER BY game, finishes DESC"
```

A View's source is its `?ref=` tag if it has one, else the linking site, else `direct`.

## Local

`npm test` runs the Worker against a fixture build and a throwaway local D1 (`tests/worker.test.ts`). To try it by hand:

```sh
npm run build
npx wrangler d1 migrations apply spratt-dev --local
npx wrangler dev
```

Local requests come from `localhost`, not `jspratt.dev`, so they read counts and the Leaderboard but don't add Events, Views, Likes, Plays, Finishes or Scores. The game still sends its reports, and the Worker answers each with 204, which is how to see them fire in the browser's network panel.
