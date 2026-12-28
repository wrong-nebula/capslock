import { expect, test } from "bun:test";
import { badgeSnippets, findCreator, LAST_RANK_ON_BADGE, renderBadgePageHtml, renderBadgeSvg } from "../website/creatorBadge";
import { CREATORS, rankCreators } from "../website/creators";
import { renderCreatorsPageHtml } from "../website/creatorsPage";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const library: any[] = CREATORS.map((creator) => ({
  slug: `game-${creator.x.toLowerCase()}`,
  title: "Game",
  tagline: "A game.",
  authorHandle: creator.authors?.[0] ?? creator.x,
  sourceKind: "url",
  thumbnailUrl: null,
}));
const ranking = rankCreators(library);

test("the badge shows the rank of the top creators only", () => {
  expect(renderBadgeSvg(4)).toContain(">Ranked #4 on CAPSLOCK<");
  expect(renderBadgeSvg(LAST_RANK_ON_BADGE)).toContain(`>Ranked #${LAST_RANK_ON_BADGE} on CAPSLOCK<`);
  for (const rank of [LAST_RANK_ON_BADGE + 1, null]) {
    expect(renderBadgeSvg(rank)).toContain(">Browser game creator<");
    expect(renderBadgeSvg(rank)).not.toContain("Ranked");
  }
  // An image on another site cannot load anything else and must not run anything.
  expect(renderBadgeSvg(4)).not.toMatch(/<script|<image|@import|url\(/);
});

test("every creator's badge links to a place that exists", () => {
  const page = renderCreatorsPageHtml(ranking, ORIGIN, "2026-12-29");
  const ids = [...page.matchAll(/ id="(x-[^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size).toBe(CREATORS.length);
  expect(ids.length).toBe(CREATORS.length);
  for (const creator of CREATORS) {
    const { link, image, html, markdown } = badgeSnippets(creator, ORIGIN);
    if (link.includes("#")) expect(ids).toContain(link.split("#")[1]!);
    else expect(link).toStartWith(`${ORIGIN}/creators/`);
    expect(findCreator(image.match(/\/badge\/(.+)\.svg$/)![1]!)).toBe(creator);
    expect(html).toContain(link);
    expect(markdown).toContain(image);
    // The rank would be wrong as soon as it changes.
    expect(html + markdown).not.toMatch(/ranked #/i);
  }
});

test("the page shows the code for the chosen creator and an example before that", () => {
  expect(findCreator(" @THEO ")?.x).toBe("theo");
  expect(findCreator("nobody")).toBeNull();
  const chosen = renderBadgePageHtml(ranking, findCreator("theo"), ORIGIN);
  expect(chosen).toContain('<option value="theo" selected>');
  expect(chosen).toContain("&lt;a href=&quot;https://capslock.run/creators/theo&quot;&gt;");
  expect(chosen).toContain('content="noindex, follow"');
  const empty = renderBadgePageHtml(ranking, null, ORIGIN);
  expect(empty).toContain("An example");
  expect(empty).not.toContain('class="snippet"');
  expect(renderBadgePageHtml([], null, ORIGIN)).toContain("Show my badge");
});

test("a badge still loads when the library does not, without a rank and only for a minute", async () => {
  const broken: any = { prepare: () => ({ bind: () => ({ all: async () => { throw new Error("down"); } }) }) };
  const get = (path: string) => handleRegistryRoutes(new Request(`${ORIGIN}${path}`), { REGISTRY_DB: broken } as any);
  const res = (await get("/badge/theo.svg"))!;
  expect(res.status).toBe(200);
  expect(res.headers.get("content-type")).toStartWith("image/svg+xml");
  expect(res.headers.get("cache-control")).toBe("public, max-age=60");
  expect(res.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
  expect(await res.text()).toContain("Listed on CAPSLOCK");
  expect(await get("/badge/nobody.svg")).toBeNull();
});
