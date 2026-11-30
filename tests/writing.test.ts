import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buildSite } from "./helpers.ts";

const fixtures = (mode: "production" | "preview") =>
  ({ contentDir: "tests/fixtures/posts/content", mode }) as const;

test("A Post is served at /writing/<slug>/ from its filename", () => {
  const page = buildSite(fixtures("production")).html("writing/newer-post/index.html");
  assert.equal(page.querySelector("h1")?.text, "Newer Post");
  assert.match(page.text, /Hello newer\./);
});

test("/writing lists published Posts newest first with title link, date and description", () => {
  const rows = buildSite(fixtures("production")).html("writing/index.html").querySelectorAll("main li");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].querySelector("a")?.getAttribute("href"), "/writing/newer-post/");
  assert.equal(rows[0].querySelector("a")?.text, "Newer Post");
  assert.ok(rows[0].querySelector("time")?.getAttribute("datetime")?.startsWith("2026-03-10"));
  assert.match(rows[0].text, /The newer one\./);
  assert.equal(rows[1].querySelector("a")?.text, "Older Post");
});

test("A Post ends with links to its older and newer neighbours and to /writing", () => {
  const site = buildSite(fixtures("production"));
  const newer = site.html("writing/newer-post/index.html").querySelector('nav[aria-label="More writing"]');
  assert.equal(newer?.querySelector("a[data-older]")?.getAttribute("href"), "/writing/older-post/");
  assert.equal(newer?.querySelector("a[data-newer]"), null);
  assert.equal(newer?.querySelector("a.all-writing")?.getAttribute("href"), "/writing/");
  const older = site.html("writing/older-post/index.html").querySelector('nav[aria-label="More writing"]');
  assert.equal(older?.querySelector("a[data-newer]")?.getAttribute("href"), "/writing/newer-post/");
  assert.match(older?.querySelector("a[data-newer]")?.text ?? "", /Newer Post/);
  assert.equal(older?.querySelector("a[data-older]"), null);
});

test("An updated date is shown only when set", () => {
  const site = buildSite(fixtures("production"));
  const withUpdate = site.html("writing/newer-post/index.html");
  assert.ok(withUpdate.querySelector('time[data-updated]'));
  assert.ok(withUpdate.querySelector('time[data-updated]')!.getAttribute("datetime")!.startsWith("2026-04-01"));
  assert.equal(site.html("writing/older-post/index.html").querySelector("time[data-updated]"), null);
});

test("A Draft is absent from its route and /writing in production", () => {
  const site = buildSite(fixtures("production"));
  assert.equal(existsSync(join(site.outDir, "writing/secret-draft/index.html")), false);
  assert.doesNotMatch(site.read("writing/index.html"), /Secret Draft/);
});

test("A Draft is present in preview", () => {
  const site = buildSite(fixtures("preview"));
  assert.match(site.html("writing/secret-draft/index.html").text, /Draft body\./);
  assert.match(site.read("writing/index.html"), /Secret Draft/);
});

test("A Post missing title, description or date fails the build", () => {
  assert.throws(
    () => buildSite({ contentDir: "tests/fixtures/posts-invalid/content", mode: "production" }),
    /./,
  );
});

test("/writing builds with zero Posts", () => {
  const site = buildSite({ contentDir: "tests/fixtures/zero/content", mode: "production" });
  assert.equal(site.html("writing/index.html").querySelectorAll("main li").length, 0);
});

test("Code blocks are highlighted at build time with no client JS", () => {
  const page = buildSite(fixtures("production")).html("writing/newer-post/index.html");
  assert.ok(page.querySelector("pre.astro-code"));
  assert.equal(page.querySelectorAll("script:not([data-cf-beacon]):not([data-copy-link-script]):not([data-holiday-script]):not([type=\"application/ld+json\"])").length, 0);
});

test("Homepage does not link to /writing when there are no Posts", () => {
  const html = buildSite({ contentDir: "tests/fixtures/zero/content", mode: "production" }).read("index.html");
  assert.doesNotMatch(html, /href="\/writing/);
});

test("A Post's thumbnail shows on /writing and in Recent writing when it has one and not otherwise", () => {
  const site = buildSite(fixtures("production"));
  for (const rows of [
    site.html("writing/index.html").querySelectorAll("main li"),
    site.html("index.html").querySelectorAll("section.recent-writing li"),
  ]) {
    const img = rows[0].querySelector("img");
    assert.equal(img?.getAttribute("src"), "/writing/newer-post.png");
    assert.equal(img?.getAttribute("alt"), "", "it is decorative; the title names the Post");
    assert.equal(rows[1].querySelector("img"), null);
  }
});

test("A Post ends with a Copy link that is a real link to its canonical URL", () => {
  const page = buildSite(fixtures("production")).html("writing/newer-post/index.html");
  const link = page.querySelector(".post-actions a[data-copy-link]");
  assert.equal(link?.getAttribute("href"), "https://jspratt.dev/writing/newer-post/");
  assert.equal(link?.text.trim(), "Copy link");
  assert.equal(link?.querySelector("[aria-live]")?.getAttribute("aria-live"), "polite");
  // Besides the production analytics beacon, the only scripts are inline: the copy handler and the Holiday ones.
  assert.deepEqual(
    page.querySelectorAll("script").map((s) => s.getAttribute("src")).filter(Boolean),
    ["https://static.cloudflareinsights.com/beacon.min.js"],
  );
  assert.match(page.querySelector("script[data-copy-link-script]")?.text ?? "", /navigator\.clipboard\.writeText/);
});

test("A Post's tags show on /writing, in Recent writing and in its header when it has them and not otherwise", () => {
  const site = buildSite(fixtures("production"));
  const tags = (el: { querySelectorAll(s: string): { text: string }[] } | null) =>
    el!.querySelectorAll("[data-tag]").map((t) => t.text);
  for (const rows of [
    site.html("writing/index.html").querySelectorAll("main li"),
    site.html("index.html").querySelectorAll("section.recent-writing li"),
  ]) {
    assert.deepEqual(tags(rows[0]), ["AI", "Career"]);
    assert.deepEqual(tags(rows[1]), []);
  }
  assert.deepEqual(tags(site.html("writing/newer-post/index.html").querySelector(".post-head")), ["AI", "Career"]);
  assert.equal(site.html("writing/older-post/index.html").querySelector(".post-head .tags"), null);
});

test("The build lists its published Posts, with tags, for the stats dashboard", () => {
  const posts = JSON.parse(buildSite(fixtures("production")).read("stats/posts.json"));
  assert.deepEqual(posts, [
    { slug: "newer-post", title: "Newer Post", date: "2026-03-10", tags: ["AI", "Career"] },
    { slug: "older-post", title: "Older Post", date: "2026-01-05", tags: [] },
  ]);
});
