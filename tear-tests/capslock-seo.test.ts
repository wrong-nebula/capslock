import { expect, test } from "bun:test";
import { canonicalRedirect } from "../website/canonicalHost";
import { findCategoryHub } from "../website/categories";
import { fillHomeRoot, renderHomeApp } from "../website/homePage";
import { renderPlayMarkdown, renderPlayPageHtml } from "../website/playPages";
import { IMPORTANT_PATHS } from "../website/searchConsole";

const ORIGIN = "https://capslock.run";
const TODAY = "2026-12-28";

const game = (slug: string, extra = {}): any => ({
  slug,
  title: slug,
  tagline: "A game.",
  authorHandle: "maker",
  sourceKind: "url",
  platform: "web",
  genre: "Web",
  playUrl: `https://example.com/${slug}`,
  dailySeedUrl: `https://example.com/${slug}?seed=${TODAY}`,
  playPageUrl: `/play/${slug}`,
  portalUri: `capslock://play/${slug}`,
  pinUri: `capslock://pin/${slug}`,
  remixUrl: "https://clay.now/",
  thumbnailUrl: null,
  hasDailySeed: true,
  hasLiveControls: false,
  tags: ["web"],
  ...extra,
});
const playPage = (g: any) => renderPlayPageHtml(g, [], TODAY, { origin: ORIGIN });

test("the homepage has its text and links before any script runs", () => {
  const page = fillHomeRoot('<body><div id="root"></div></body>', renderHomeApp(305, ["wordle"]));
  expect(page).toMatch(/<h1[^>]*>[^]*?\w[^]*?<\/h1>/);
  expect(page).toContain('href="/games"');
  expect(page).toContain('href="/play/wordle"');
  expect(page).toContain("305");
});

test("www pages move to the main address with their path and query", () => {
  const go = (url: string, method = "GET") => canonicalRedirect(new Request(url, { method }));
  const moved = go("https://www.capslock.run/games?q=drift");
  expect(moved?.status).toBe(301);
  expect(moved?.headers.get("location")).toBe("https://capslock.run/games?q=drift");
  expect(go("https://www.capslock.run/robots.txt", "HEAD")?.status).toBe(301);
  expect(go("https://capslock.run/games")).toBeNull();
  expect(go("https://www.capslock.run/api/v1/feed")).toBeNull();
  expect(go("https://www.capslock.run/install.sh")).toBeNull();
  expect(go("https://www.capslock.run/games", "POST")).toBeNull();
  expect(go("http://localhost:8787/games")).toBeNull();
});

test("only games the server can replay say they have a daily seed", () => {
  for (const slug of ["chess-com", "wordle", "geoguessr"]) {
    expect(playPage(game(slug))).not.toMatch(/daily (shared )?seed|daily ghost/i);
    expect(renderPlayMarkdown(game(slug), ORIGIN, TODAY, [], [])).not.toMatch(/daily seed|daily ghost/i);
  }
  expect(playPage(game("neon-dash", { sourceKind: "bundle" }))).toContain("have a daily seed?");
  expect(renderPlayMarkdown(game("neon-dash"), ORIGIN, TODAY, [], [])).toContain("Daily Seed");
});

test("Search Console checks category pages that exist", () => {
  const hubs = IMPORTANT_PATHS.filter((p) => p.startsWith("/games/"));
  expect(hubs.length).toBeGreaterThan(0);
  for (const path of hubs) expect(findCategoryHub(path.slice("/games/".length))).not.toBeNull();
});
