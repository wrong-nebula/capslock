import { afterAll, beforeAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { RENAMED_GAMES_JS, renamedTo } from "../website/renamedGames";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const OLD = "baba-make-level";
const NEW = "shapez-io";
const folder = fileURLToPath(new URL("../website/migrations/", import.meta.url));
const realFetch = globalThis.fetch;
const sql = new Database(":memory:");
let before: any;

const prepare = (query: string, args: any[] = []): any => ({
  bind: (...values: any[]) => prepare(query, values),
  first: async () => sql.query(query).get(...args) ?? null,
  all: async () => ({ results: sql.query(query).all(...args) }),
  run: async () => (sql.query(query).run(...args), { success: true }),
});
const open = (path: string, init?: RequestInit) =>
  handleRegistryRoutes(new Request(ORIGIN + path, init), { REGISTRY_DB: { prepare } } as any) as Promise<Response | null>;

beforeAll(() => {
  globalThis.fetch = (async (input: any) =>
    String(input).endsWith("/api/v1/auth/me")
      ? Response.json({ user: { id: "1", handle: "wrong-nebula", githubUrl: "https://github.com/wrong-nebula" } })
      : new Response("{}", { status: 404 })) as any;
  for (const file of readdirSync(folder).filter((f) => f.endsWith(".sql")).sort()) {
    if (file.startsWith("0022")) {
      const event = sql.query("INSERT INTO analytics_events (ts, day, kind, target) VALUES (1, 1, ?, ?)");
      event.run("game_view", OLD);
      event.run("game_view", "low-sun");
      event.run("search", OLD);
      sql.query("INSERT INTO game_embeddings VALUES (?, 'm', 1, '[1]', 'h', 1)").run(OLD);
      before = sql.query("SELECT * FROM games WHERE slug = ?").get(OLD);
    }
    sql.exec(readFileSync(folder + file, "utf8"));
  }
});
afterAll(() => {
  globalThis.fetch = realFetch;
  sql.close();
});

test("the migration moves the game and its counts, and nothing else", () => {
  expect(before.title).toBe("Shapez.io");
  expect(sql.query("SELECT * FROM games WHERE slug = ?").get(NEW)).toEqual({ ...before, slug: NEW });
  expect(sql.query("SELECT 1 FROM games WHERE slug = ?").get(OLD)).toBeNull();
  expect(sql.query("SELECT kind, target FROM analytics_events ORDER BY id").values()).toEqual([
    ["game_view", NEW], ["game_view", "low-sun"], ["search", OLD],
  ]);
  expect(sql.query("SELECT slug FROM game_embeddings").values()).toEqual([[NEW]]);
});

test("the old address leads to the new page", async () => {
  for (const [from, to] of [[OLD, NEW], [`${OLD}/`, NEW], [`${OLD}.md`, `${NEW}.md`], [`${OLD}?ref=x`, `${NEW}?ref=x`]]) {
    const res = (await open(`/play/${from}`))!;
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe(`${ORIGIN}/play/${to}`);
  }
  const page = (await open(`/play/${NEW}`))!;
  expect(page.status).toBe(200);
  const html = await page.text();
  expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/play/${NEW}"`);
  expect(html).not.toContain(`/play/${OLD}`);
  expect(await open("/play/no-such-game")).toBeNull();
  for (const name of ["constructor", "__proto__", "low-sun"]) expect(renamedTo(name)).toBeNull();
});

test("the owner's forms accept the old address and use the new name", async () => {
  const headers = { authorization: "Bearer test" };
  const found = await (await open(`/api/v1/game-links?slug=${OLD}`, { headers }))!.json();
  expect(found).toMatchObject({ ok: true, slug: NEW, title: "Shapez.io", links: [] });
});

test("saved and recent games move to the new name", () => {
  const store: Record<string, string> = {
    "capslock.savedGames.v1": JSON.stringify([{ slug: OLD, title: "Shapez.io", url: `/play/${OLD}` }, "low-sun", { slug: NEW, title: "Twice" }]),
    "capslock.recentGames.v1": JSON.stringify([OLD, "low-sun"]),
  };
  const run = () =>
    new Function("localStorage", RENAMED_GAMES_JS)({ getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) });
  run();
  expect(JSON.parse(store["capslock.savedGames.v1"])).toEqual([{ slug: NEW, title: "Shapez.io", url: `/play/${NEW}` }, "low-sun"]);
  expect(JSON.parse(store["capslock.recentGames.v1"])).toEqual([NEW, "low-sun"]);
  for (const odd of ["not json", "null", "{}", "[null, 5]"]) {
    store["capslock.savedGames.v1"] = odd;
    run();
    expect(store["capslock.savedGames.v1"]).toBe(odd);
  }
});
