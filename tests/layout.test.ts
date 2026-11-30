import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { test } from "node:test";
import { buildSite, pageCss, type Site } from "./helpers.ts";

// The posts fixture has Projects and Posts, so every kind of page is built.
const site = buildSite({ contentDir: "tests/fixtures/posts/content", mode: "production" });
const css = pageCss(site);

/** Every built .html file under a directory, relative to the build. */
function htmlFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? htmlFiles(join(dir, e.name))
      : e.name.endsWith(".html")
        ? [relative(site.outDir, join(dir, e.name))]
        : [],
  );
}

// A Game's own page fills the screen with the game and has its own tests
// (games.test.ts). The Games page listing them is an ordinary page.
// /out/<name>/ pages are Click out redirects, not pages of the site.
const pages = htmlFiles(site.outDir).filter(
  (p) => (!p.startsWith("games/") || p === "games/index.html") && !p.startsWith("out/"),
);

test("every kind of page is built", () => {
  for (const p of ["index.html", "404.html", "writing/index.html", "writing/newer-post/index.html", "games/index.html"]) {
    assert.ok(pages.includes(p), `${p} is built`);
  }
});

test("every page has the header with Writing, Games and the three Links", () => {
  for (const page of pages) {
    const doc = site.html(page);
    const header = doc.querySelector("header.site-header");
    assert.ok(header, `${page} has the header`);
    const nav = header.querySelectorAll('nav[aria-label="Site"] a').map((a) => a.getAttribute("href"));
    assert.deepEqual(nav, ["/writing/", "/games/"], `${page} links to Writing and Games`);
    const links = header.querySelectorAll('nav[aria-label="Links"] a').map((a) => a.getAttribute("href"));
    assert.deepEqual(
      links,
      ["/out/github/", "/out/linkedin/", "/out/email/"],
      `${page} shows the Links, through Click outs`,
    );
  }
});

test("Writing is marked as the current page on /writing and its Posts only", () => {
  const current = (page: string) => site.html(page).querySelector('nav[aria-label="Site"] a[href="/writing/"]')?.getAttribute("aria-current");
  assert.equal(current("writing/index.html"), "page");
  assert.equal(current("writing/newer-post/index.html"), "page");
  assert.equal(current("index.html"), undefined);
  assert.equal(current("games/index.html"), undefined);
});

test("Games is marked as the current page on the Games page only", () => {
  const current = (page: string) => site.html(page).querySelector('nav[aria-label="Site"] a[href="/games/"]')?.getAttribute("aria-current");
  assert.equal(current("games/index.html"), "page");
  for (const page of ["index.html", "writing/index.html", "writing/newer-post/index.html"]) {
    assert.equal(current(page), undefined, page);
  }
});

test("the name is the first h1 on the Homepage and a header link to / everywhere else", () => {
  const home = site.html("index.html");
  const names = home.querySelectorAll("[data-name]");
  assert.equal(names.length, 1, "the header leaves the name out on the Homepage");
  assert.equal(names[0].tagName, "H1");
  assert.equal(names[0].text, "Fixture Person");
  assert.ok(home.querySelector("main")?.innerHTML.trimStart().includes("Fixture Person"));
  for (const page of pages.filter((p) => p !== "index.html")) {
    const name = site.html(page).querySelector("header [data-name]");
    assert.equal(name?.tagName, "A", `${page}: the name is a link`);
    assert.equal(name?.getAttribute("href"), "/");
    assert.equal(name?.text.trim(), "Fixture Person");
  }
});

test("the main content scrolls with the page, with a skip link to it", () => {
  for (const page of pages) {
    const doc = site.html(page);
    assert.equal(doc.querySelector("main")?.getAttribute("id"), "content", page);
    assert.equal(doc.querySelector("a.skip")?.getAttribute("href"), "#content", page);
  }
  assert.doesNotMatch(css, /overflow-y:\s*auto/, "nothing scrolls inside a box");
});

test("the Homepage links to all writing only when there are more Posts than it shows", () => {
  // The fixture has two Posts and Recent writing shows three.
  assert.equal(site.html("index.html").querySelector(".more"), null);
  const many = buildSite({ contentDir: "tests/fixtures/many/content", mode: "production" });
  assert.equal(many.html("index.html").querySelector(".more a")?.getAttribute("href"), "/writing/");
});

/** WCAG contrast ratio between two #rrggbb colours. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The raw value of a custom property declared in the shipped CSS. */
function declared(name: string): string {
  const m = css.match(new RegExp(`${name}\\s*:\\s*([^;}]+)`));
  assert.ok(m, `token ${name} is declared`);
  return m[1].trim().toLowerCase();
}

/** A custom property declared as a hex colour, expanded to #rrggbb. */
function token(name: string): string {
  const value = declared(name);
  const m = value.match(/^#([0-9a-f]{6}|[0-9a-f]{3})$/);
  assert.ok(m, `token ${name} is a hex colour, got ${value}`);
  return m[1].length === 3 ? `#${[...m[1]].map((c) => c + c).join("")}` : value;
}

test("text meets 4.5:1 on the background it sits on", () => {
  const pairs: [string, string][] = [
    // The page.
    ["--ink", "--page"],
    ["--ink-soft", "--page"],
    ["--link", "--page"],
    // The yellow column, where the header, Intro and footer sit.
    ["--ink", "--band"],
    ["--ink-soft", "--band"],
    ["--link", "--band"],
    // Cards and the white keys.
    ["--ink", "--card"],
    ["--ink-soft", "--card"],
    ["--link", "--card"],
    ["--ink", "--row-hover"],
    // The role line: yellow on ink.
    ["--yellow", "--ink"],
    // A Post's code block.
    ["--astro-code-foreground", "--code-bg"],
    ["--astro-code-token-comment", "--code-bg"],
    ["--astro-code-token-constant", "--code-bg"],
    ["--astro-code-token-function", "--code-bg"],
    ["--astro-code-token-keyword", "--code-bg"],
    ["--astro-code-token-link", "--code-bg"],
    ["--astro-code-token-parameter", "--code-bg"],
    ["--astro-code-token-punctuation", "--code-bg"],
    ["--astro-code-token-string", "--code-bg"],
    ["--astro-code-token-string-expression", "--code-bg"],
    // Writing in the header and the 404's Go home.
    ["--on-key", "--key"],
    ["--on-key", "--key-hover"],
  ];
  for (const [fg, bg] of pairs) {
    const ratio = contrast(token(fg), token(bg));
    assert.ok(ratio >= 4.5, `${fg} on ${bg} is ${ratio.toFixed(2)}:1`);
  }
});

test("type is plain CSS: no web fonts, system sans, serif Post prose", () => {
  assert.doesNotMatch(css, /@font-face|fonts\.googleapis/);
  assert.match(declared("--font-body"), /^system-ui/);
  assert.match(declared("--font-prose"), /serif$/);
  assert.match(declared("--font-mono"), /monospace$/);
});

test("links have a visible focus ring", () => {
  assert.match(css, /a:focus-visible\s*\{[^}]*outline:\s*3px solid var\(--accent\)/);
});

test("any motion respects prefers-reduced-motion", () => {
  const reduced = css.match(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{([^@]*)/)?.[1] ?? "";
  assert.match(reduced, /\.rows a\s*[,{][^}]*transition:\s*none/);
  assert.match(reduced, /\.brick\s*[,{][^}]*animation:\s*none/, "the bricks are already built");
});

test("the brick stack is in the Homepage Intro only, aria-hidden and with nothing focusable", () => {
  const stack = site.html("index.html").querySelectorAll(".hero [data-chrome]");
  assert.equal(stack.length, 1);
  assert.equal(stack[0].getAttribute("aria-hidden"), "true");
  assert.equal(stack[0].querySelectorAll("a, button, [tabindex]").length, 0);
  for (const page of pages.filter((p) => p !== "index.html")) {
    assert.equal(site.html(page).querySelector("[data-chrome]"), null, `${page} has no brick stack`);
  }
});

test("no page ships a script, apart from the analytics beacon, the Holiday decorations, a Post's Copy link handler and JSON-LD", () => {
  const beacon = /^https:\/\/static\.cloudflareinsights\.com\//;
  for (const page of pages) {
    const isPost = /^writing\/[^/]+\/index\.html$/.test(page);
    for (const s of site.html(page).querySelectorAll("script")) {
      if (isPost && s.hasAttribute("data-copy-link-script")) continue;
      if (s.hasAttribute("data-holiday-script") && !s.hasAttribute("src")) continue;
      // Structured data for search engines; browsers never run it.
      if (s.getAttribute("type") === "application/ld+json" && !s.hasAttribute("src")) continue;
      assert.match(s.getAttribute("src") ?? "", beacon, `${page} ships a script`);
    }
  }
});

test("production pages carry exactly one analytics beacon with the site token", () => {
  for (const page of pages) {
    const scripts = site.html(page).querySelectorAll('script[src^="https://static.cloudflareinsights.com/"]');
    assert.equal(scripts.length, 1, `${page} has one beacon`);
    assert.equal(JSON.parse(scripts[0].getAttribute("data-cf-beacon")!).token, "fixture-token");
    assert.ok(scripts[0].hasAttribute("defer"), `${page} defers the beacon`);
  }
});

test("preview builds, and sites without a token, ship no beacon", () => {
  const preview = buildSite({ contentDir: "tests/fixtures/posts/content", mode: "preview" });
  const beacons = (s: Site) => s.html("index.html").querySelectorAll('script:not([data-holiday-script]):not([type="application/ld+json"])').length;
  assert.equal(beacons(preview), 0);
  const noToken = buildSite({ contentDir: "tests/fixtures/content", mode: "production" });
  assert.equal(beacons(noToken), 0);
});

/** Screenshots inside a Post, at writing/<slug>/<file>. */
const isPostImage = (p: string): boolean =>
  /^writing\/[^/]+\/[^/]+\.(webp|png|jpe?g)$/.test(relative(site.outDir, p));

/** Listing thumbnails: a Post's at writing/<slug>.<ext>, plus game-thumbs/ and projects/. */
const isThumbnail = (p: string): boolean =>
  /^(writing|game-thumbs|projects)\/[^/]+\.(webp|png|jpe?g)$/.test(relative(site.outDir, p));

test("Lighthouse budget: the built site stays under 106 KB", () => {
  // Share cards are only fetched by link-preview crawlers, never by a page load.
  // Post images load lazily below the fold, so they have their own cap below.
  // Thumbnails grow with every Post, Game and Project, so each has its own cap below.
  // Games load only on their own page, so they have their own cap (games.test.ts).
  // How this site counts visits is one text page few readers open; its own cap is below.
  // The Holiday decorations load only from 20 November to 25 December; their own cap is below.
  // Was 100 KB; the Holiday's boot script, inline on every page all year, took it to 106.
  const total = (dir: string): number =>
    readdirSync(dir).reduce((sum, f) => {
      const p = join(dir, f);
      if (f === "social.png" || f === "cards" || f === "games" || f === "privacy" || isPostImage(p) || isThumbnail(p)) return sum;
      if (isHolidayDecoration(p)) return sum;
      return sum + (statSync(p).isDirectory() ? total(p) : statSync(p).size);
    }, 0);
  assert.ok(total(site.outDir) < 106 * 1024);
});

/** The Holiday's lights and switch: a script and a sheet, loaded only in season. */
const isHolidayDecoration = (p: string): boolean =>
  /^_astro\/holiday(-decorations)?\.[\w-]+\.(js|css)$/.test(relative(site.outDir, p));

test("Lighthouse budget: the Holiday decorations stay under 16 KB", () => {
  const files = readdirSync(join(site.outDir, "_astro")).map((f) => join(site.outDir, "_astro", f)).filter(isHolidayDecoration);
  assert.equal(files.length, 2, "one script, one sheet");
  assert.ok(files.reduce((sum, p) => sum + statSync(p).size, 0) < 16 * 1024);
});

test("Lighthouse budget: each thumbnail stays under 40 KB", () => {
  const thumbs = ["writing", "game-thumbs", "projects"]
    .flatMap((d) => readdirSync(join(site.outDir, d)).map((f) => join(site.outDir, d, f)))
    .filter(isThumbnail);
  assert.ok(thumbs.length > 0, "the build has thumbnails to check");
  for (const p of thumbs) {
    const kb = statSync(p).size / 1024;
    assert.ok(kb < 40, `${relative(site.outDir, p)} is ${kb.toFixed(1)} KB`);
  }
});

test("Lighthouse budget: How this site counts visits is text only, under 8 KB", () => {
  assert.ok(statSync(join(site.outDir, "privacy/index.html")).size < 8 * 1024);
  assert.equal(site.html("privacy/index.html").querySelectorAll("img").length, 0);
});

test("Lighthouse budget: each image inside a Post stays under 80 KB", () => {
  const writing = join(site.outDir, "writing");
  const images = readdirSync(writing, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .flatMap((e) => readdirSync(join(writing, e.name)).map((f) => join(writing, e.name, f)))
    .filter(isPostImage);
  for (const p of images) {
    const kb = statSync(p).size / 1024;
    assert.ok(kb < 80, `${relative(site.outDir, p)} is ${kb.toFixed(1)} KB`);
  }
});

test("every page's footer links to How this site counts visits", () => {
  for (const page of pages) {
    assert.ok(site.html(page).querySelector('footer a[href="/privacy/"]'), `${page} links to it`);
  }
});

test("How this site counts visits says what is kept, and for how long", () => {
  const text = site.html("privacy/index.html").querySelector("main")!.text.replace(/\s+/g, " ");
  for (const promise of [/400 days/, /never stores your IP address/, /13 months/, /kept for good/]) assert.match(text, promise);
  for (const kind of ["A View", "A Play", "A Finish", "A Like", "An Interest", "A Click out"]) assert.ok(text.includes(kind), kind);
});
