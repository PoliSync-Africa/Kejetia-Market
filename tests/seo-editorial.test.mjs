import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const sitemap = read("../src/app/sitemap.ts");
const robots = read("../src/app/robots.ts");
const blogIndex = read("../src/app/blog/page.tsx");
const blogArticle = read("../src/app/blog/[slug]/page.tsx");
const content = read("../src/lib/seo-editorial-content.ts");
const roadmap = read("../docs/seo/content-roadmap.md");
const baseline = read("../docs/seo/ai-visibility-baseline.md");

test("editorial hub and each published guide are explicitly included in the public sitemap", () => {
  for (const path of [
    'path: "/blog"',
    'path: "/blog/safe-online-shopping-in-ghana-checklist"',
    'path: "/blog/how-to-compare-mobile-phones-online-in-ghana"',
    'path: "/blog/buying-fashion-online-in-ghana"',
    'path: "/blog/how-small-businesses-can-sell-online-in-ghana"',
    'path: "/blog/questions-to-ask-before-paying-an-online-vendor"',
  ]) assert.ok(sitemap.includes(path), "Missing sitemap entry: " + path);
});

test("SEO crawler policy exposes public search content and declares the sitemap", () => {
  for (const agent of ["OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "Googlebot", "bingbot"]) {
    assert.match(robots, new RegExp('userAgent: "' + agent + '"'));
  }
  assert.match(robots, /sitemap: `\$\{siteUrl\}\/sitemap\.xml`/);
  assert.match(robots, /userAgent: "GPTBot"[\s\S]*?disallow: "\/"/);
  assert.match(robots, /userAgent: "ClaudeBot"[\s\S]*?disallow: "\/"/);
});

test("editorial routes provide unique metadata, canonicals, and article structured data", () => {
  assert.match(blogIndex, /alternates: \{ canonical: new URL\("\/blog"/);
  assert.match(blogArticle, /export async function generateMetadata/);
  assert.match(blogArticle, /generateStaticParams/);
  assert.match(blogArticle, /"@type": "Article"/);
  assert.match(blogArticle, /mainEntityOfPage: canonical/);
  assert.match(blogArticle, /notFound\(\)/);
  assert.equal((content.match(/slug: "/g) || []).length, 5);
});

test("editorial roadmap contains 30 topics, 25 AI prompts, and explicit measurement caveats", () => {
  for (const phrase of ["30-topic editorial backlog", "25 natural-language questions", "qualitative review", "not a verified estimate", "/weekly SEO and AI visibility loop/i"]) {
    assert.ok(phrase.startsWith("/") ? new RegExp(phrase.slice(1, phrase.lastIndexOf("/")), "i").test(roadmap) : roadmap.includes(phrase), "Missing roadmap section: " + phrase);
  }
  assert.match(roadmap, /Do not equate impressions or AI mentions with sales/);
});

test("AI visibility pricing prompt matches the latest published vendor pricing policy", () => {
  assert.match(baseline, /GH₵29\.90 introductory monthly \(3 paid months\) \/ GH₵85 monthly \/ GH₵999 yearly/);
  assert.doesNotMatch(baseline, /GH₵40 introductory monthly|GH₵960 yearly/);
});
