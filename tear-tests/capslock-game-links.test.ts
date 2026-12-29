import { afterEach, beforeEach, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { checkGameLink, checkGameLinks, loadGameLinks, MAX_GAME_LINKS, platformLabel, saveGameLinks } from "../website/gameLinks";
import { escapeHtml, renderPlayMarkdown, renderPlayPageHtml } from "../website/playPages";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const MAIN = "https://example.com/play";
const ITCH = "https://maker.itch.io/comet";
const STEAM = "https://store.steampowered.com/app/620";
const realFetch = globalThis.fetch;

let sql: Database;
let db: any;

beforeEach(() => {
  sql = new Database(":memory:");
  sql.exec(readFileSync(fileURLToPath(new URL("../website/migrations/0018_game_links.sql", import.meta.url)), "utf8"));
  sql.exec("CREATE TABLE games (slug TEXT, title TEXT, tagline TEXT, author_handle TEXT, source_kind TEXT, play_url TEXT, tags_json TEXT, removed_at INTEGER)");
  sql.query("INSERT INTO games VALUES ('comet', 'Comet', '', 'maker', 'url', ?, '[]', NULL)").run(MAIN);
  sql.query("INSERT INTO games VALUES ('gone', 'Gone', '', 'maker', 'url', ?, '[]', 1)").run(MAIN);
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

const good = (url: string) => {
  const link = checkGameLink(url);
  if (!link.ok) throw new Error(`${url}: ${link.error}`);
  return link.value;
};

test("game pages are recognised and tracking tags are dropped", () => {
  for (const [url, platform, saved] of [
    [`${ITCH}?utm_source=x#top`, "itch", ITCH],
    [`${STEAM}/Portal_2/?snr=1_7`, "steam", `${STEAM}/Portal_2`],
    ["https://store.epicgames.com/en-US/p/comet", "epic", "https://store.epicgames.com/en-US/p/comet"],
    ["https://www.newgrounds.com/portal/view/12345", "newgrounds", "https://www.newgrounds.com/portal/view/12345"],
    ["https://gamejolt.com/games/comet/9876", "gamejolt", "https://gamejolt.com/games/comet/9876"],
    ["https://www.crazygames.com/game/comet", "crazygames", "https://www.crazygames.com/game/comet"],
    ["https://poki.com/en/g/comet", "poki", "https://poki.com/en/g/comet"],
    ["https://www.gamepix.com/play/comet", "gamepix", "https://www.gamepix.com/play/comet"],
    ["https://www.y8.com/games/comet", "y8", "https://www.y8.com/games/comet"],
    ["https://playgama.com/game/comet", "playgama", "https://playgama.com/game/comet"],
    ["https://apps.apple.com/us/app/comet/id123456", "app-store", "https://apps.apple.com/us/app/comet/id123456"],
    ["https://play.google.com/store/apps/details?hl=en&id=com.maker.comet", "google-play", "https://play.google.com/store/apps/details?id=com.maker.comet"],
    ["https://comet.example.com/?level=2#start", "site", "https://comet.example.com/?level=2"],
  ]) {
    expect(good(url)).toEqual({ platform, url: saved });
  }
});

test("a lookalike address never gets a platform's name", () => {
  for (const url of ["https://steampowered.com.evil.com/app/620", "https://itch.io.evil.com/comet", "https://evilitch.io/comet", "https://evil.com/store.steampowered.com/app/620"]) {
    expect(good(url).platform).toBe("site");
    expect(platformLabel(good(url).platform)).toBe("Creator’s site");
  }
  expect(platformLabel("constructor")).toBe("Creator’s site");
});

test("unsafe, private and non-game links are refused", () => {
  for (const url of [
    null, 5, "", "comet", "javascript:alert(1)", "data:text/html,x", "http://maker.itch.io/comet",
    "https://store.steampowered.com@evil.com/app/620", "https://user:pass@maker.itch.io/comet", "https://example.com:8443/x",
    "https://localhost/x", "https://127.0.0.1/x", "https://2130706433/x", "https://[::1]/x", "https://printer.local/x", "https://localhost./x",
    "https://capslock.run/play/comet", "https://www.capslock.run/", `https://example.com/${"a".repeat(500)}`,
    "https://itch.io/games", "https://www.itch.io/comet", "https://maker.itch.io/", "https://store.steampowered.com/", "https://store.steampowered.com/search/?term=x",
    "https://poki.com/", "https://play.google.com/store/apps/details", "https://play.google.com/store/apps/details?id=<b>",
  ]) {
    expect({ url, ok: checkGameLink(url).ok }).toEqual({ url, ok: false });
  }
});

test("a list has one link per platform and never repeats the main link", () => {
  const ok = (links: unknown, main = MAIN) => checkGameLinks(links, main).ok;
  expect(ok([])).toBe(true);
  expect(ok([ITCH, STEAM])).toBe(true);
  expect(ok("x")).toBe(false);
  expect(ok([ITCH, "https://maker.itch.io/other"])).toBe(false);
  expect(ok([MAIN])).toBe(false);
  expect(ok([ITCH], "https://maker.itch.io/comet?a=1")).toBe(false);
  expect(ok(["https://comet.example.com/"])).toBe(true); // Another site is fine when the main link is also a site.
  expect(ok(Array(MAX_GAME_LINKS + 1).fill(ITCH))).toBe(false);
});

test("links keep their order, are replaced as a whole and bad rows stay hidden", async () => {
  await saveGameLinks(db, "comet", [good(STEAM), good(ITCH)]);
  expect((await loadGameLinks(db, "comet")).map((l) => l.platform)).toEqual(["steam", "itch"]);
  await saveGameLinks(db, "comet", [good(ITCH)]);
  expect(await loadGameLinks(db, "comet")).toEqual([{ platform: "itch", url: ITCH }]);
  sql.exec("INSERT INTO game_links VALUES ('comet', 'steam', 'https://evil.com/', 1), ('comet', 'site', 'javascript:alert(1)', 2)");
  expect(await loadGameLinks(db, "comet")).toEqual([{ platform: "itch", url: ITCH }]);

  const twice = [good(ITCH), good(ITCH)];
  await expect(saveGameLinks(db, "comet", twice)).rejects.toThrow();
  expect((await loadGameLinks(db, "comet")).length).toBe(1);
});

function signInAs(login: string | null) {
  globalThis.fetch = (async (input: any) => {
    const url = String(input?.url ?? input);
    if (login && url.endsWith("/api/v1/auth/me")) {
      return Response.json({ user: { id: "1", handle: login, githubUrl: `https://github.com/${login}` } });
    }
    return new Response("{}", { status: 404 });
  }) as any;
}
async function call(method: string, body?: unknown, query = ""): Promise<any> {
  const request = new Request(`${ORIGIN}/api/v1/game-links${query}`, {
    method,
    headers: { authorization: "Bearer test" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const res = (await handleRegistryRoutes(request, { REGISTRY_DB: db } as any))!;
  return { status: res.status, ...((await res.json()) as object) };
}

test("only the catalog owner can read or change links", async () => {
  for (const login of [null, "someone-else"]) {
    signInAs(login);
    expect((await call("POST", { slug: "comet", links: [ITCH] })).status).toBe(403);
    expect((await call("GET", undefined, "?slug=comet")).status).toBe(403);
  }
  expect(await loadGameLinks(db, "comet")).toEqual([]);

  signInAs("wrong-nebula");
  expect(await call("POST", { slug: "comet", links: [STEAM, ITCH] })).toMatchObject({ status: 200, links: [{ platform: "steam" }, { platform: "itch" }] });
  expect(await call("GET", undefined, "?slug=comet")).toMatchObject({ status: 200, title: "Comet", links: [{ url: STEAM, label: "Steam" }, { url: ITCH, label: "itch.io" }] });
});

test("a refused save changes nothing", async () => {
  signInAs("wrong-nebula");
  await call("POST", { slug: "comet", links: [ITCH] });
  expect((await call("POST", { slug: "comet", links: [STEAM, "http://bad.com"] })).status).toBe(422);
  expect((await call("POST", { slug: "comet" })).status).toBe(422);
  for (const slug of ["nope", "gone", undefined, 5]) expect((await call("POST", { slug, links: [] })).status).toBe(404);
  expect((await call("POST", null)).status).toBe(404);
  expect((await loadGameLinks(db, "comet")).length).toBe(1);
  expect((await call("POST", { slug: "comet", links: [] })).status).toBe(200);
  expect(await loadGameLinks(db, "comet")).toEqual([]);
});

const game: any = {
  slug: "comet", title: "Comet", tagline: "A game.", authorHandle: "maker", sourceKind: "url", platform: "web", genre: "Web",
  playUrl: MAIN, dailySeedUrl: MAIN, playPageUrl: "/play/comet", portalUri: "capslock://launch/comet", pinUri: "capslock://pin/comet",
  remixUrl: "https://clay.now/", thumbnailUrl: null, hasDailySeed: false, hasLiveControls: false, tags: [],
};

test("the page shows the row only when there is another place to play", () => {
  const page = (links?: any[]) => renderPlayPageHtml(game, [], "2026-12-28", { origin: ORIGIN, links });
  for (const html of [page(), page([])]) expect(html).not.toContain('id="also-on-title"');

  const odd = good("https://comet.example.com/?a=1&b='2'");
  const html = page([good(ITCH), odd]);
  expect(html).toContain("Also play on");
  expect(html).toContain(`<a href="${ITCH}" target="_blank" rel="noopener"`);
  expect(html).toContain(`<a href="${escapeHtml(odd.url)}"`);
  expect(html.indexOf(`href="${ITCH}"`)).toBeLessThan(html.indexOf(`href="${escapeHtml(odd.url)}"`));

  const md = (links?: any[]) => renderPlayMarkdown(game, ORIGIN, "2026-12-28", [], [], links);
  expect(md()).not.toContain("Also play on");
  expect(md([good(ITCH)])).toContain(`**Also play on:** [itch.io](${ITCH})`);
});
