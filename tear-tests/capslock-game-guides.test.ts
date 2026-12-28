import { expect, test } from "bun:test";
import { GAME_GUIDES } from "../website/gameGuides";
import { renderGamesDirectoryHtml, renderPlayMarkdown, renderPlayPageHtml } from "../website/playPages";

const ORIGIN = "https://capslock.run";
const TODAY = "2026-12-28";

const game = (slug: string): any => ({
  slug,
  title: `Title ${slug}`,
  tagline: "A game.",
  authorHandle: "maker",
  sourceKind: "url",
  platform: "web",
  genre: "Web",
  playUrl: `https://example.com/${slug}`,
  dailySeedUrl: `https://example.com/${slug}`,
  playPageUrl: `/play/${slug}`,
  portalUri: `capslock://play/${slug}`,
  pinUri: `capslock://pin/${slug}`,
  remixUrl: "https://clay.now/",
  thumbnailUrl: null,
  hasDailySeed: false,
  hasLiveControls: false,
  tags: ["web"],
});
const page = (slug: string) => renderPlayPageHtml(game(slug), [], TODAY, { origin: ORIGIN });

test("every guide has what a player looks for, with sources", () => {
  expect(new Set(GAME_GUIDES.map((g) => g.slug)).size).toBe(GAME_GUIDES.length);
  for (const guide of GAME_GUIDES) {
    expect(guide.summary.length).toBeLessThanOrEqual(170);
    expect(guide.howToPlay.length).toBeGreaterThan(1);
    expect(guide.controls.length).toBeGreaterThan(1);
    expect(guide.phone).toMatch(/^(Yes|No|Partly)\b/);
    expect(guide.madeBy.length).toBeGreaterThan(0);
    expect(guide.sources.length).toBeGreaterThan(0);
    for (const source of guide.sources) expect(source.url).toStartWith("https://");
    expect(guide.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Nobody's pronouns are known from these sources.
    expect(JSON.stringify(guide)).not.toMatch(/\b(he|she|his|her|him|hers)\b/i);
  }
});

test("the guide is on the page, in its Markdown twin and in structured data", () => {
  for (const guide of GAME_GUIDES) {
    const html = page(guide.slug);
    expect(html).toContain(`How to play Title ${guide.slug}`);
    for (const source of guide.sources) expect(html).toContain(`href="${source.url}"`);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]);
    const faq = data["@graph"].find((node: any) => node["@type"] === "FAQPage").mainEntity;
    expect(faq.map((q: any) => q.acceptedAnswer.text)).toContain(guide.phone);
    const markdown = renderPlayMarkdown(game(guide.slug), ORIGIN, TODAY, [], []);
    expect(markdown).toContain(guide.summary);
    expect(markdown).toContain(guide.howToPlay[0]);
  }
});

test("games without a guide keep their short page", () => {
  expect(page("some-other-game")).not.toContain("guide-panel");
});

test("/games says what it is in its heading, title and first sentence", () => {
  const html = renderGamesDirectoryHtml([game("a"), game("b")], TODAY, { origin: ORIGIN, allCount: 305 });
  expect(html).toContain("<h1>Free browser games you can play now</h1>");
  expect(html).toMatch(/<title>305 Free Browser Games/);
  expect(html).toMatch(/hero-lead">Pick from 305 games/);
});
