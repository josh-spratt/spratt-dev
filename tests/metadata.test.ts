import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildSite } from "./helpers.ts";

const site = buildSite({ contentDir: "tests/fixtures/posts/content", mode: "production" });

const meta = (doc: ReturnType<typeof site.html>, selector: string) =>
  doc.querySelector(selector)?.getAttribute("content");

const pages = [
  {
    file: "index.html",
    url: "https://jspratt.dev/",
    title: "Fixture Person",
    description: "Fixture homepage description.",
    type: "website",
  },
  {
    file: "writing/index.html",
    url: "https://jspratt.dev/writing/",
    title: "Writing | Fixture Person",
    description: "Writing by Fixture Person.",
    type: "website",
  },
  {
    file: "writing/newer-post/index.html",
    url: "https://jspratt.dev/writing/newer-post/",
    title: "Newer Post | Fixture Person",
    description: "The newer one.",
    type: "article",
  },
  {
    file: "games/index.html",
    url: "https://jspratt.dev/games/",
    title: "Games | Fixture Person",
    description: "Games by Fixture Person, to play in the browser.",
    type: "website",
  },
  {
    file: "404.html",
    url: undefined, // served at any URL, so there is nothing to canonicalise
    title: "Not found | Fixture Person",
    description: undefined,
    type: "website",
  },
];

for (const p of pages) {
  test(`${p.file} has title, canonical, Open Graph, Twitter, lang and theme-color`, () => {
    const doc = site.html(p.file);
    assert.equal(doc.querySelector("title")?.text, p.title);
    assert.equal(doc.querySelector("html")?.getAttribute("lang"), "en");
    assert.equal(doc.querySelector('link[rel="canonical"]')?.getAttribute("href"), p.url);
    assert.equal(meta(doc, 'meta[name="theme-color"]'), "#f2c230");
    assert.equal(meta(doc, 'meta[property="og:title"]'), p.title);
    assert.equal(meta(doc, 'meta[property="og:url"]'), p.url);
    assert.equal(meta(doc, 'meta[property="og:type"]'), p.type);
    // The fixture Posts have no card in public/cards, so every page falls back to the site's.
    assert.equal(meta(doc, 'meta[property="og:image"]'), "https://jspratt.dev/social.png");
    assert.equal(meta(doc, 'meta[property="og:image:width"]'), "1200");
    assert.equal(meta(doc, 'meta[property="og:image:height"]'), "630");
    assert.ok(meta(doc, 'meta[property="og:image:alt"]'));
    assert.equal(meta(doc, 'meta[name="twitter:card"]'), "summary_large_image");
    assert.equal(doc.querySelector('meta[name="twitter:site"]'), null);
    assert.equal(meta(doc, 'meta[name="description"]'), p.description);
    assert.equal(meta(doc, 'meta[property="og:description"]'), p.description);
  });
}

test("A Post page carries its published and updated times; other pages don't", () => {
  const post = site.html("writing/newer-post/index.html");
  assert.equal(meta(post, 'meta[property="article:published_time"]'), "2026-03-10T00:00:00.000Z");
  assert.equal(meta(post, 'meta[property="article:modified_time"]'), "2026-04-01T00:00:00.000Z");
  assert.equal(meta(site.html("writing/older-post/index.html"), 'meta[property="article:modified_time"]'), undefined);
  assert.equal(meta(site.html("index.html"), 'meta[property="article:published_time"]'), undefined);
});

const jsonLd = (file: string) => {
  const scripts = site.html(file).querySelectorAll('script[type="application/ld+json"]');
  return scripts.map((s) => JSON.parse(s.text));
};

test("A Post page describes itself as a BlogPosting by the site's owner", () => {
  const [ld, ...rest] = jsonLd("writing/newer-post/index.html");
  assert.equal(rest.length, 0);
  assert.equal(ld["@context"], "https://schema.org");
  assert.equal(ld["@type"], "BlogPosting");
  assert.equal(ld.headline, "Newer Post");
  assert.equal(ld.description, "The newer one.");
  assert.equal(ld.url, "https://jspratt.dev/writing/newer-post/");
  assert.equal(ld.datePublished, "2026-03-10T00:00:00.000Z");
  assert.equal(ld.dateModified, "2026-04-01T00:00:00.000Z");
  assert.equal(ld.image, "https://jspratt.dev/social.png");
  assert.equal(ld.author.name, "Fixture Person");
  assert.deepEqual(ld.author.sameAs, ["https://github.com/fixture", "https://www.linkedin.com/in/fixture"]);
  // Never updated: modified falls back to published.
  const [older] = jsonLd("writing/older-post/index.html");
  assert.equal(older.dateModified, older.datePublished);
});

test("The Homepage describes the site's owner as a ProfilePage; list pages carry no JSON-LD", () => {
  const [ld] = jsonLd("index.html");
  assert.equal(ld["@type"], "ProfilePage");
  assert.equal(ld.mainEntity["@type"], "Person");
  assert.equal(ld.mainEntity.name, "Fixture Person");
  assert.equal(ld.mainEntity.jobTitle, "Fixture role line");
  for (const file of ["writing/index.html", "games/index.html", "404.html"]) {
    assert.equal(jsonLd(file).length, 0, file);
  }
});

test("Every published Post shares its own 1200×630 card", async () => {
  const sharp = (await import("sharp")).default;
  const real = buildSite({ mode: "production" });
  const slugs = real
    .html("writing/index.html")
    .querySelectorAll("main li a")
    .map((a) => a.getAttribute("href")!.split("/")[2]);
  assert.ok(slugs.length > 0);
  for (const slug of slugs) {
    const doc = real.html(`writing/${slug}/index.html`);
    assert.equal(meta(doc, 'meta[property="og:image"]'), `https://jspratt.dev/cards/${slug}.png`, `${slug}: run npm run cards`);
    assert.equal(meta(doc, 'meta[property="og:image:alt"]'), doc.querySelector("h1")?.text);
    const { width, height } = await sharp(join(real.outDir, "cards", `${slug}.png`)).metadata();
    assert.deepEqual([width, height], [1200, 630], slug);
  }
});

test("icons are present and referenced", () => {
  for (const f of ["favicon.svg", "favicon.ico", "apple-touch-icon.png", "social.png"]) {
    assert.ok(existsSync(join(site.outDir, f)), `${f} exists`);
  }
  const doc = site.html("index.html");
  assert.equal(doc.querySelector('link[rel="icon"][type="image/svg+xml"]')?.getAttribute("href"), "/favicon.svg");
  assert.equal(doc.querySelector('link[rel="icon"][sizes="32x32"]')?.getAttribute("href"), "/favicon.ico");
  assert.equal(doc.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href"), "/apple-touch-icon.png");
  assert.equal(doc.querySelector('link[rel="manifest"]'), null);
});

test("robots.txt points at the sitemap, which lists pages but not Drafts", () => {
  assert.match(site.read("robots.txt"), /^Sitemap: https:\/\/jspratt\.dev\/sitemap-index\.xml$/m);
  const index = site.read("sitemap-index.xml");
  assert.match(index, /sitemap-0\.xml/);
  const map = site.read("sitemap-0.xml");
  assert.match(map, /https:\/\/jspratt\.dev\/writing\/newer-post\//);
  assert.match(map, /https:\/\/jspratt\.dev\/games\/</);
  assert.doesNotMatch(map, /secret-draft/);
});
