import { expect, test } from "bun:test";
import { AI_MADE_SLUGS, aiUsed } from "../website/aiMade";
import { findCategoryHub, inferGameCategories } from "../website/categories";
import { renderGamesDirectoryHtml } from "../website/playPages";

const game = (slug: string, tags: string[] = ["3d"]): any => ({
  slug,
  title: `Title ${slug}`,
  tagline: "A game.",
  authorHandle: "someone",
  sourceKind: "url",
  platform: "web",
  genre: "Playable Web",
  playUrl: "https://example.com/",
  playPageUrl: `https://capslock.run/play/${slug}`,
  portalUri: `capslock://launch/${slug}`,
  pinUri: `capslock://pin/${slug}`,
  remixUrl: "https://clay.now/",
  dailySeedUrl: "https://example.com/",
  thumbnailUrl: null,
  tags,
});
const hub = findCategoryHub("ai-made")!;
const library = [...AI_MADE_SLUGS, "dragonsweeper", "slow-roads"].map((slug) => game(slug));
const listed = library.filter((g) => hub.match(g));
const page = renderGamesDirectoryHtml(listed, "2026-12-29", { origin: "https://capslock.run", category: hub, allCount: library.length });

test("the page lists every sourced game, names its AI and nothing else", () => {
  expect(listed.map((g) => g.slug)).toEqual(AI_MADE_SLUGS);
  expect(page).toContain(`<title>${AI_MADE_SLUGS.length} AI-Made Browser Games You Can Play Free | CAPSLOCK</title>`);
  expect(page.split('class="card-ai"').length - 1).toBe(AI_MADE_SLUGS.length);
  expect(page).toContain('<p class="card-ai">AI-made with Claude Opus 5.6</p>');
  expect(page).not.toContain("/play/dragonsweeper");
  expect(page).not.toContain("{count}");
  expect(page).toContain('<link rel="canonical" href="https://capslock.run/games/ai-made" />');
});

test("every answer in the structured data is also on the page", () => {
  const ld = JSON.parse(page.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]!);
  const faq = ld["@graph"].find((n: any) => n["@type"] === "FAQPage").mainEntity.slice(1);
  expect(faq.length).toBe(3);
  for (const item of faq) {
    expect(page).toContain(`<h2>${item.name}</h2>`);
    expect(page).toContain(`<p>${item.acceptedAnswer.text}</p>`);
  }
  const used = (ai: string) => AI_MADE_SLUGS.filter((slug) => aiUsed(slug).includes(ai)).length;
  expect(faq[0].acceptedAnswer.text).toContain(`${used("Claude Opus 5.6")} were made with Claude Opus 5.6`);
  expect(faq[0].acceptedAnswer.text).toContain(`${used("GPT-6.3 Astra")} with GPT-6.3 Astra`);
  expect(page.split('class="ai-time ').length - 1).toBe(7);
});

test("one label with several AIs is split into each of them", () => {
  expect(aiUsed("lof-last-on-the-floor")).toEqual(["Claude Opus 5.6", "GPT-6.3 Astra", "Gemini 4 Neon"]);
  expect(aiUsed("baby-tower-defense")).toEqual(["Claude Opus 5.6", "GPT-6.3 Astra"]);
  expect(aiUsed("coo")).toEqual([]);
  expect(aiUsed("dragonsweeper")).toEqual([]);
});

test("AI-made is not a genre and leaves other pages alone", () => {
  expect(inferGameCategories(game("low-sun")).map((c) => c.slug)).not.toContain("ai-made");
  expect(inferGameCategories(game("nothing-known", [])).map((c) => c.slug)).toEqual(["arcade"]);
  const other = renderGamesDirectoryHtml(library, "2026-12-29", { origin: "https://capslock.run", category: findCategoryHub("3d")! });
  expect(other).not.toContain("card-ai");
  expect(other).not.toContain("ai-notes");
  expect(other).toContain('href="/games/ai-made"');
});
