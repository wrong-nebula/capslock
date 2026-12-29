import { afterEach, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { handleAnalyticsRoutes } from "../website/analytics";
import { renderAnalyticsDashboardHtml } from "../website/analyticsPage";
import { clicksCountedSince, fetchGameStats } from "../website/creatorReports";
import { renderGameLinks } from "../website/gameLinks";
import { escapeHtml } from "../website/playPages";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const DAY = 86_400_000;
const NOW = Date.now();
const TODAY = Math.floor(NOW / DAY);
const realFetch = globalThis.fetch;

let sql: Database;
let db: any;

beforeEach(() => {
  sql = new Database(":memory:");
  for (const name of ["0006_analytics", "0011_play_and_search_detail", "0018_game_links", "0020_creator_reports", "0021_game_goals"]) {
    sql.exec(readFileSync(fileURLToPath(new URL(`../website/migrations/${name}.sql`, import.meta.url)), "utf8"));
  }
  sql.exec(`CREATE TABLE games (slug TEXT, title TEXT, tagline TEXT, author_handle TEXT, source_kind TEXT, play_url TEXT, tags_json TEXT,
    visibility TEXT, removed_at INTEGER, popularity_score REAL, updated_at INTEGER)`);
  const add = sql.query("INSERT INTO games VALUES (?, ?, '', ?, 'url', ?, '[]', ?, ?, 50, 1)");
  add.run("low-sun", "Low <Sun>", "brandongalang", "https://example.com/a", "public", null);
  add.run("hidden", "Hidden Game", "brandongalang", "https://example.com/b", "unlisted", null);
  add.run("gone", "Gone Game", "brandongalang", "https://example.com/c", "public", 1);
  add.run("other", "Other Game", "Dimillian", "https://example.com/d", "public", null);
  sql.exec("INSERT INTO game_links VALUES ('low-sun', 'itch', 'https://maker.itch.io/low-sun', 0), ('low-sun', 'steam', 'https://store.steampowered.com/app/620', 1)");
  const prepare = (query: string, args: any[] = []): any => ({
    bind: (...values: any[]) => prepare(query, values),
    first: async () => sql.query(query).get(...args) ?? null,
    all: async () => ({ results: sql.query(query).all(...args) }),
    run: async () => (sql.query(query).run(...args), { success: true }),
  });
  db = { prepare };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  sql.close();
});

const event = (kind: string, target: string, visitor: string, daysAgo = 0, meta = "") =>
  sql.query("INSERT INTO analytics_events (ts, day, kind, target, meta, visitor_key) VALUES (?, ?, ?, ?, ?, ?)").run(
    daysAgo === 0 ? NOW : (TODAY - daysAgo) * DAY + 5, TODAY - daysAgo, kind, target, meta, visitor);
const click = (platform: string, visitor: string, daysAgo = 0) => event("platform_open", "low-sun", visitor, daysAgo, platform);

test("a click is saved with its platform, unless it is unknown or the visitor opted out", async () => {
  const send = (body: object, headers = {}) =>
    handleAnalyticsRoutes(
      new Request(`${ORIGIN}/api/v1/analytics/event`, { method: "POST", headers: { "user-agent": "Mozilla/5.0 (Macintosh)", ...headers }, body: JSON.stringify(body) }),
      { REGISTRY_DB: db } as any
    );
  const body = { kind: "platform_open", target: "Low-Sun", meta: "steam", visitor: "visitor-123" };
  await send(body);
  await send({ ...body, meta: "site" });
  for (const meta of ["", "constructor", "<b>", "Steam"]) await send({ ...body, meta });
  for (const headers of [{ dnt: "1" }, { "sec-gpc": "1" }, { "user-agent": "Googlebot" }]) await send(body, headers);
  expect(sql.query("SELECT kind, target, meta FROM analytics_events").all()).toEqual([
    { kind: "platform_open", target: "low-sun", meta: "steam" },
    { kind: "platform_open", target: "low-sun", meta: "site" },
  ]);
  expect(JSON.stringify(sql.query("SELECT * FROM analytics_events").all())).not.toContain("visitor-123");
});

test("each button says which game and platform it opens", () => {
  const html = renderGameLinks("low-sun", [{ platform: "steam", url: "https://store.steampowered.com/app/620" }], escapeHtml);
  expect(html).toContain('data-cl-track="platform_open" data-cl-target="low-sun" data-cl-meta="steam"');
});

test("one visitor counts once a day per platform, over 7 and 30 days", async () => {
  click("steam", "a"); click("steam", "a"); click("itch", "a"); // Same day: one per platform.
  click("steam", "a", 1); click("steam", "b", 6); // Day 7 is in the week.
  click("steam", "b", 7); click("steam", "c", 29); // Only in the month.
  click("steam", "c", 30); click("steam", ""); // Too old, and no visitor to tell repeats apart.
  event("game_view", "low-sun", "a"); event("game_view", "low-sun", "a"); event("game_view", "low-sun", "b", 10);
  event("browser_play", "low-sun", "a"); event("app_play", "low-sun", "a"); event("app_play", "low-sun", "b");
  event("goal_done", "low-sun", "a"); event("goal_done", "low-sun", "a"); event("goal_done", "low-sun", "b", 8);
  event("game_view", "other", "a");

  const stats = await fetchGameStats(db, ["low-sun", "quiet"], NOW);
  expect(stats.get("low-sun")).toEqual({
    visits: { week: 1, month: 2 },
    plays: { week: 2, month: 2 },
    goals: { week: 1, month: 2 },
    clicks: new Map([["itch", { week: 1, month: 1 }], ["steam", { week: 3, month: 5 }]]),
  });
  expect(stats.get("quiet")).toEqual({ visits: { week: 0, month: 0 }, plays: { week: 0, month: 0 }, goals: { week: 0, month: 0 }, clicks: new Map() });
  expect(stats.has("other")).toBe(false);
});

test("the report says when click counting is newer than 30 days", async () => {
  expect(await clicksCountedSince(db, NOW)).toBeNull();
  click("steam", "a", 3);
  expect(await clicksCountedSince(db, NOW)).toMatch(/^\w+ \d+, \d{4}$/);
  click("steam", "a", 40);
  expect(await clicksCountedSince(db, NOW)).toBeNull();
});

function signInAs(login: string | null) {
  globalThis.fetch = (async (input: any) => {
    if (login && String(input?.url ?? input).endsWith("/api/v1/auth/me")) {
      return Response.json({ user: { id: "1", handle: login, githubUrl: `https://github.com/${login}` } });
    }
    return new Response("{}", { status: 404 });
  }) as any;
}
async function manage(body?: unknown): Promise<any> {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body) };
  const res = (await handleRegistryRoutes(
    new Request(`${ORIGIN}/api/v1/creator-reports`, { ...init, headers: { authorization: "Bearer test" } }), { REGISTRY_DB: db } as any))!;
  return { status: res.status, ...((await res.json()) as object) };
}
const open = (url: string, method = "GET") => handleRegistryRoutes(new Request(url, { method }), { REGISTRY_DB: db } as any);

test("only the catalog owner can list, make or turn off links", async () => {
  for (const login of [null, "someone-else"]) {
    signInAs(login);
    expect((await manage()).status).toBe(403);
    for (const action of ["create", "turn-off"]) expect((await manage({ action, creator: "brandongalang" })).status).toBe(403);
  }
  signInAs("wrong-nebula");
  expect((await manage({ action: "create", creator: "nobody-we-know" })).status).toBe(404);
  expect((await manage({ action: "create" })).status).toBe(404);
  expect((await manage({ action: "drop", creator: "brandongalang" })).status).toBe(400);
  expect(sql.query("SELECT COUNT(*) AS n FROM creator_reports").get()).toEqual({ n: 0 });
});

test("a link opens until it is replaced or turned off, and its code is never stored or listed", async () => {
  signInAs("wrong-nebula");
  const first = (await manage({ action: "create", creator: "@BrandonGalang" })).url;
  expect(first).toMatch(/^https:\/\/capslock\.run\/report\/[a-f0-9]{64}$/);
  const code = first.split("/").pop();
  expect(JSON.stringify(sql.query("SELECT * FROM creator_reports").all())).not.toContain(code);
  const list = await manage();
  expect(JSON.stringify(list)).not.toContain(code);
  expect(list.creators.filter((c: any) => c.linkMadeAt).map((c: any) => c.x)).toEqual(["brandongalang"]);
  expect((await open(first))?.status).toBe(200);
  expect(await (await open(first, "HEAD"))!.text()).toBe("");

  const second = (await manage({ action: "create", creator: "brandongalang" })).url;
  expect(await open(first)).toBeNull();
  expect((await open(second))?.status).toBe(200);
  await manage({ action: "turn-off", creator: "brandongalang" });
  expect(await open(second)).toBeNull();
  for (const bad of ["", "x", "0".repeat(64), code.toUpperCase()]) expect(await open(`${ORIGIN}/report/${bad}`)).toBeNull();
});

test("a report shows only that creator's public games, and stays private", async () => {
  signInAs("wrong-nebula");
  const { url } = await manage({ action: "create", creator: "brandongalang" });
  click("steam", "a"); click("poki", "a", 2); event("game_view", "other", "a");
  const res = (await open(url))!;
  const html = await res.text();
  expect(res.headers.get("cache-control")).toBe("private, no-store");
  expect(res.headers.get("referrer-policy")).toBe("no-referrer");
  expect(res.headers.get("x-robots-tag")).toContain("noindex");
  expect(html).toContain("Low &lt;Sun&gt;");
  for (const absent of ["Hidden Game", "Gone Game", "Other Game", "<script", url.split("/").pop()]) expect(html).not.toContain(absent);
  const row = (label: string) => new RegExp(`<th scope="row">${label}</th><td>(\\d+)</td><td>(\\d+)</td>`).exec(html)?.slice(1);
  expect(row("Steam")).toEqual(["1", "1"]);
  expect(row("itch.io")).toEqual(["0", "0"]);
  expect(row("Poki <small>link removed</small>")).toEqual(["1", "1"]);
  expect(html).toContain("Clicks are not plays");
  expect(html).not.toContain("Daily goal"); // Only for games that have goals.
  sql.exec("INSERT INTO game_goals VALUES ('low-sun', 0, 'Finish')");
  expect(await (await open(url))!.text()).toContain("Daily goal marked done");
});

test("a database failure shows an error, never zeros", async () => {
  signInAs("wrong-nebula");
  const { url } = await manage({ action: "create", creator: "brandongalang" });
  sql.exec("DROP TABLE analytics_events");
  const res = (await open(url))!;
  expect(res.status).toBe(503);
  expect(res.headers.get("cache-control")).toBe("private, no-store");
});

test("the dashboard script has no syntax errors", () => {
  const scripts = [...renderAnalyticsDashboardHtml(ORIGIN).matchAll(/<script>([^]*?)<\/script>/g)];
  expect(scripts.length).toBeGreaterThan(0);
  for (const [, code] of scripts) expect(() => new Function(code)).not.toThrow();
});
