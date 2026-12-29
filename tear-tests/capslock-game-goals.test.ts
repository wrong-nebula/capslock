import { afterEach, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkGoals, GAME_GOAL_JS, goalOfTheDay, loadGoals, saveGoals } from "../website/gameGoals";
import { renderPlayPageHtml } from "../website/playPages";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const TODAY = "2026-12-29";
const GOALS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven"];
const realFetch = globalThis.fetch;

let sql: Database;
let db: any;

beforeEach(() => {
  sql = new Database(":memory:");
  sql.exec(readFileSync(fileURLToPath(new URL("../website/migrations/0021_game_goals.sql", import.meta.url)), "utf8"));
  sql.exec("CREATE TABLE games (slug TEXT, title TEXT, tagline TEXT, author_handle TEXT, source_kind TEXT, play_url TEXT, tags_json TEXT, removed_at INTEGER)");
  const add = sql.query("INSERT INTO games VALUES (?, ?, '', 'maker', 'url', 'https://example.com/', '[]', NULL)");
  add.run("comet", "Comet");
  add.run("neon-dash", "Neon Dash");
  const prepare = (query: string, args: any[] = []): any => ({
    bind: (...values: any[]) => prepare(query, values),
    first: async () => sql.query(query).get(...args) ?? null,
    all: async () => ({ results: sql.query(query).all(...args) }),
    run: async () => (sql.query(query).run(...args), { success: true }),
    runNow: () => sql.query(query).run(...args),
  });
  db = { prepare, batch: async (list: any[]) => sql.transaction(() => list.forEach((s) => s.runNow()))() };
});
afterEach(() => {
  globalThis.fetch = realFetch;
  sql.close();
});

test("a game has seven different short goals, or none", () => {
  const ok = (goals: unknown) => checkGoals(goals).ok;
  expect(checkGoals([" One\t now ", ...GOALS.slice(1), "", "  "])).toEqual({ ok: true, value: ["One now", ...GOALS.slice(1)] });
  expect(ok([])).toBe(true);
  expect(ok(["", " "])).toBe(true);
  for (const bad of [null, "One", GOALS.slice(1), [...GOALS, "Eight"], [...GOALS.slice(1), 5], [...GOALS.slice(1), "seven"],
    [...GOALS.slice(1), "x".repeat(101)], [...GOALS.slice(1), "See https://evil.com"], [...GOALS.slice(1), "Go to www.evil.com"]]) {
    expect(ok(bad)).toBe(false);
  }
});

test("the goal changes every day and comes back after a week", () => {
  const day = (n: number) => new Date(Date.parse(TODAY) + n * 86_400_000).toISOString().slice(0, 10);
  const week = Array.from({ length: 7 }, (_, n) => goalOfTheDay(GOALS, day(n)));
  expect(new Set(week).size).toBe(7);
  expect(goalOfTheDay(GOALS, day(7))).toBe(week[0]);
  expect(goalOfTheDay([], TODAY)).toBeNull();
});

test("saving replaces every goal, or none when it fails", async () => {
  await saveGoals(db, "comet", GOALS);
  expect(await loadGoals(db, "comet")).toEqual(GOALS);
  await expect(saveGoals(db, "comet", ["New", null as any])).rejects.toThrow();
  expect(await loadGoals(db, "comet")).toEqual(GOALS);
  await saveGoals(db, "comet", []);
  expect(await loadGoals(db, "comet")).toEqual([]);
});

function signInAs(login: string | null) {
  globalThis.fetch = (async (input: any) =>
    login && String(input?.url ?? input).endsWith("/api/v1/auth/me")
      ? Response.json({ user: { id: "1", handle: login, githubUrl: `https://github.com/${login}` } })
      : new Response("{}", { status: 404 })) as any;
}
async function call(body?: unknown, query = ""): Promise<any> {
  const init = body === undefined ? {} : { method: "POST", body: JSON.stringify(body) };
  const res = (await handleRegistryRoutes(
    new Request(`${ORIGIN}/api/v1/game-goals${query}`, { ...init, headers: { authorization: "Bearer test" } }), { REGISTRY_DB: db } as any))!;
  return { status: res.status, ...((await res.json()) as object) };
}

test("only the catalog owner can read or change goals, and never for a game with a top 10", async () => {
  for (const login of [null, "someone-else"]) {
    signInAs(login);
    expect((await call({ slug: "comet", goals: GOALS })).status).toBe(403);
    expect((await call(undefined, "?slug=comet")).status).toBe(403);
  }
  signInAs("wrong-nebula");
  expect((await call({ slug: "nope", goals: GOALS })).status).toBe(404);
  expect((await call({ slug: "neon-dash", goals: GOALS })).status).toBe(409);
  expect((await call({ slug: "comet", goals: ["One"] })).status).toBe(422);
  expect((await call({ slug: "comet" })).status).toBe(422);
  expect(sql.query("SELECT COUNT(*) AS n FROM game_goals").get()).toEqual({ n: 0 });
  expect((await call({ slug: "comet", goals: GOALS })).status).toBe(200);
  expect(await call(undefined, "?slug=comet")).toMatchObject({ title: "Comet", goals: GOALS });
});

const page = (goals?: string[], opts = {}) =>
  renderPlayPageHtml({
    slug: "comet", title: "Comet", tagline: "A game.", authorHandle: "maker", sourceKind: "url", platform: "web", genre: "Web",
    playUrl: "https://example.com/", dailySeedUrl: "https://example.com/", playPageUrl: "/play/comet", portalUri: "capslock://launch/comet",
    pinUri: "capslock://pin/comet", remixUrl: "https://clay.now/", thumbnailUrl: null, hasDailySeed: false, hasLiveControls: false, tags: [],
  } as any, [], TODAY, { origin: ORIGIN, goals, ...opts });

test("the page shows today's goal, says nobody checks it, and leaves it out when there is none", () => {
  for (const html of [page(), page([]), page(GOALS, { canPost: true })]) expect(html).not.toContain('id="goal-title"');
  const html = page(GOALS.map((g) => `${g} <b>"now"</b>`));
  const goal = goalOfTheDay(GOALS, TODAY)!;
  expect(html).toContain(`<p class="goal-text">${goal} &lt;b&gt;&quot;now&quot;&lt;/b&gt;</p>`);
  expect(html).toContain("Set by @maker. Nobody checks this one, so there is no ranking.");
  expect(html).toContain(`${ORIGIN}/play/comet" data-cl-track="copy_link"`);
  for (const other of GOALS.filter((g) => g !== goal)) expect(html).not.toContain(`${other} &lt;b&gt;`);
  expect(() => new Function(GAME_GOAL_JS)).not.toThrow();
});
