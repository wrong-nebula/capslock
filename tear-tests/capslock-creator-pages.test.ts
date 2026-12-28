import { expect, test } from "bun:test";
import { renderCreatorPageHtml } from "../website/creatorPage";
import { CREATOR_PROFILES, findProfile, findProfileByAuthor, profilePath } from "../website/creatorProfiles";
import { CREATORS, rankCreators } from "../website/creators";
import { renderCreatorsPageHtml } from "../website/creatorsPage";

const ORIGIN = "https://capslock.run";
const library: any[] = CREATOR_PROFILES.flatMap((profile) => {
  const creator = CREATORS.find((c) => c.x === profile.x)!;
  return profile.games.map(({ slug }) => ({
    slug,
    title: slug,
    tagline: "A game.",
    authorHandle: creator.authors?.[0] ?? creator.x,
    sourceKind: "url",
    thumbnailUrl: null,
  }));
});
const ranking = rankCreators(library);

test("every profile belongs to a ranked creator and names its sources", () => {
  for (const profile of CREATOR_PROFILES) {
    expect(CREATORS.some((c) => c.x === profile.x)).toBe(true);
    expect(profile.games.length).toBeGreaterThan(0);
    expect(profile.sources.length).toBeGreaterThan(1);
    expect(profile.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const { url } of [...profile.sources, ...(profile.more ?? [])]) expect(url).toStartWith("https://");
  }
});

test("a creator page shows the summary, every note and its rank", () => {
  for (const profile of CREATOR_PROFILES) {
    const index = ranking.findIndex((e) => e.creator.x === profile.x);
    const html = renderCreatorPageHtml(profile, ranking, index, ORIGIN);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}${profilePath(profile)}" />`);
    expect(html).toContain(`#${index + 1} of ${ranking.length} creators`);
    expect(html.split("<section class=\"work\">").length - 1).toBe(profile.games.length);
    for (const { slug } of profile.games) expect(html).toContain(`href="/play/${slug}"`);
    expect(html).not.toContain("undefined");
    for (const { url } of profile.sources) expect(html).toContain(`href="${url}"`);
    // The test library has no covers, so no page may leave an empty frame for one.
    expect(html).not.toContain('class="work-cover"');
    const ld = html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]!;
    expect(JSON.parse(ld)["@graph"][0].mainEntity.name).toBe(profile.name);
  }
});

test("profiles are found by handle in any case and by catalog author", () => {
  expect(findProfile("blendibyl")?.x).toBe("BlendiByl");
  expect(findProfile("nobody")).toBeNull();
  expect(findProfileByAuthor("nealfun")?.x).toBe("nealagarwal");
  expect(findProfileByAuthor("anslo")).toBeNull();
});

test("the ranking links to every creator page", () => {
  const html = renderCreatorsPageHtml(ranking, ORIGIN);
  for (const profile of CREATOR_PROFILES) expect(html).toContain(`href="${profilePath(profile)}"`);
});
