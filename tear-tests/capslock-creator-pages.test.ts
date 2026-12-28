import { expect, test } from "bun:test";
import { withEdits } from "../website/creatorEdits";
import { renderCreatorPageHtml } from "../website/creatorPage";
import { CREATOR_PROFILES, findProfile, findProfileByAuthor, profilePath } from "../website/creatorProfiles";
import { AI_MADE_CHECKED, AI_MADE_SLUGS, aiMadeLabel } from "../website/aiMade";
import { CREATORS, rankCreators, rankingUpdatedOn } from "../website/creators";
import { renderCreatorsPageHtml } from "../website/creatorsPage";
import { fetchPlayCounts, MIN_SHOWN_PLAYS } from "../website/playCounts";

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
    const html = renderCreatorPageHtml(withEdits(profile, new Map()), ranking, index, ORIGIN);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}${profilePath(profile)}" />`);
    expect(html).toContain(`<strong>#${index + 1}</strong> <span>of ${ranking.length} creators</span>`);
    expect(html.split("<section class=\"work\">").length - 1).toBe(profile.games.length);
    for (const { slug } of profile.games) expect(html).toContain(`href="/play/${slug}"`);
    expect(html).not.toContain("undefined");
    for (const { url } of profile.sources) expect(html).toContain(`href="${url}"`);
    // The test library has no covers, so no page may leave an empty frame for one.
    expect(html).not.toContain('class="work-cover"');
    const ld = html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)![1]!;
    const entity = JSON.parse(ld)["@graph"][0].mainEntity;
    expect(entity.name).toBe(profile.name);
    expect(entity["@type"]).toBe(profile.kind === "studio" ? "Organization" : "Person");
    const peers = [...html.matchAll(/class="peer" href="([^"]+)"/g)].map((m) => m[1]);
    expect(peers.length).toBe(Math.min(6, CREATOR_PROFILES.length - 1));
    expect(peers).not.toContain(profilePath(profile));
  }
});

test("profiles are unique and never call a creator he or she", () => {
  expect(new Set(CREATOR_PROFILES.map((p) => p.x.toLowerCase())).size).toBe(CREATOR_PROFILES.length);
  for (const profile of CREATOR_PROFILES) {
    const text = [profile.summary, ...profile.games.flatMap((g) => g.notes), ...(profile.more ?? []).map((m) => m.note)].join(" ");
    expect(text).not.toMatch(/\b(he|she|his|her|hers|him)\b/i);
  }
});

test("profiles are found by handle in any case and by catalog author", () => {
  expect(findProfile("blendibyl")?.x).toBe("BlendiByl");
  expect(findProfile("nobody")).toBeNull();
  expect(findProfileByAuthor("nealfun")?.x).toBe("nealagarwal");
  expect(findProfileByAuthor("anslo")).toBeNull();
});

test("the ranking links to every creator page", () => {
  const html = renderCreatorsPageHtml(ranking, ORIGIN, "2026-12-28");
  for (const profile of CREATOR_PROFILES) expect(html).toContain(`href="${profilePath(profile)}"`);
});

test("only games with a source are marked AI-made", () => {
  expect(new Set(AI_MADE_SLUGS).size).toBe(AI_MADE_SLUGS.length);
  expect(aiMadeLabel("low-sun")).toBe("AI-made with Claude Opus 5.6");
  expect(aiMadeLabel("coo")).toBe("AI-made");
  // Handmade: its itch.io page says no generative AI was used.
  expect(aiMadeLabel("dragonsweeper")).toBeNull();
  expect(aiMadeLabel("constructor")).toBeNull();
  const html = renderCreatorsPageHtml(ranking, ORIGIN, "2026-12-28");
  const labelled = library.filter((g) => aiMadeLabel(g.slug)).length;
  expect(html).toContain(`<a href="/games/ai-made">${labelled} of the games are AI-made</a>`);
  expect(html).toContain('/play/low-sun">low-sun</a> <span class="ai-made">AI-made with Claude Opus 5.6</span>');
});

test("the updated date is the last real change, never the time of the visit", () => {
  const at = (day: string, sourceKind = "url"): any => ({ sourceKind, updatedAt: Date.parse(day) });
  expect(rankingUpdatedOn([])).toBe(AI_MADE_CHECKED);
  expect(rankingUpdatedOn([at("2026-12-01")])).toBe(AI_MADE_CHECKED);
  expect(rankingUpdatedOn([at("2027-02-03"), at("2027-01-01"), at("2027-05-05", "clay")])).toBe("2027-02-03");
  const html = renderCreatorsPageHtml(ranking, ORIGIN, "2027-02-03");
  expect(html).toContain('<time datetime="2027-02-03">February 3, 2027</time>');
  expect(html).toContain('"dateModified":"2027-02-03"');
});

test("play counts stay hidden until they mean something and never change the order", () => {
  const page = (plays: number) => renderCreatorsPageHtml(ranking, ORIGIN, "2026-12-28", new Map([["low-sun", plays]]));
  expect(page(MIN_SHOWN_PLAYS - 1)).not.toContain("times on CAPSLOCK");
  expect(page(1234)).toContain("Played 1,234 times on CAPSLOCK");
  const order = (html: string) => [...html.matchAll(/class="maker-name" href="([^"]+)"/g)].map((m) => m[1]);
  expect(order(page(1234))).toEqual(order(page(0)));
});

test("one player counts once a day per game", async () => {
  const { Database } = await import("bun:sqlite");
  const db = new Database(":memory:");
  db.run("CREATE TABLE analytics_events (kind TEXT, target TEXT, visitor_key TEXT, day INTEGER)");
  const add = (kind: string, target: string, visitor: string, day: number) =>
    db.run("INSERT INTO analytics_events VALUES (?, ?, ?, ?)", [kind, target, visitor, day]);
  add("browser_play", "low-sun", "a", 1);
  add("browser_play", "low-sun", "a", 1); // same player, same day
  add("app_play", "low-sun", "a", 2);
  add("browser_play", "low-sun", "b", 1);
  add("browser_play", "low-sun", "", 1); // no visitor key
  add("game_view", "low-sun", "c", 1); // looked, did not play
  const d1: any = { prepare: (sql: string) => ({ all: async () => ({ results: db.query(sql).all() }) }) };
  expect([...(await fetchPlayCounts(d1))]).toEqual([["low-sun", 3]]);
  expect((await fetchPlayCounts(undefined)).size).toBe(0);
  const broken: any = { prepare: () => ({ all: async () => { throw new Error("no such table"); } }) };
  expect((await fetchPlayCounts(broken)).size).toBe(0);
});
