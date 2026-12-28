import { Database } from "bun:sqlite";
import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { MAX_BIO, checkBio, checkWebsite, loadEdits, saveEdit, withEdits } from "../website/creatorEdits";
import { renderCreatorPageHtml } from "../website/creatorPage";
import { CREATOR_PROFILES, findProfile } from "../website/creatorProfiles";
import { CREATORS, rankCreators } from "../website/creators";
import { handleRegistryRoutes } from "../website/registry";

const ORIGIN = "https://capslock.run";
const BIO = "I make small games about submarines and videos about web development.";
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function setup() {
  const sqlite = new Database(":memory:");
  sqlite.exec(readFileSync(new URL("../website/migrations/0018_creator_editing.sql", import.meta.url), "utf8"));
  const prepare = (query: string) => {
    const make = (values: any[]): any => ({
      bind: (...next: any[]) => make(next),
      first: async () => sqlite.query(query).get(...values) ?? null,
      all: async () => ({ results: sqlite.query(query).all(...values) }),
      run: async () => (sqlite.query(query).run(...values), { success: true }),
    });
    return make([]);
  };
  const env: any = { REGISTRY_DB: { prepare }, X_CLIENT_ID: "client", X_CLIENT_SECRET: "secret" };
  const ask = async (path: string, init: RequestInit = {}) => handleRegistryRoutes(new Request(ORIGIN + path, init), env);
  return { sqlite, env, ask, db: env.REGISTRY_DB };
}

/** Stands in for X and remembers what it was asked. */
function fakeX(user: unknown, tokenStatus = 200) {
  const calls: { url: string; init: any }[] = [];
  globalThis.fetch = (async (url: any, init: any) => {
    calls.push({ url: String(url), init });
    if (String(url).endsWith("/token")) return Response.json({ access_token: "x-token" }, { status: tokenStatus });
    if (String(url).endsWith("/me")) return Response.json({ data: user });
    return Response.json({ revoked: true });
  }) as any;
  return calls;
}
const cookies = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]!).filter((c) => !c.endsWith("=")).join("; ");

async function signIn(ask: any, creator: string, user: unknown) {
  const calls = fakeX(user);
  const start = (await ask(`/auth/x?creator=${creator}`))!;
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const back = (await ask(`/auth/x/callback?code=abc&state=${state}`, { headers: { cookie: cookies(start) } }))!;
  return { start, back, calls, cookie: cookies(back) };
}
const save = (ask: any, creator: string, cookie: string, fields: Record<string, string>, origin = ORIGIN) =>
  ask(`/creators/${creator}/edit`, {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields).toString(),
  });

test("without the X keys there is no way in and no button", async () => {
  const { env, ask } = setup();
  delete env.X_CLIENT_SECRET;
  expect(await ask("/creators/theo/edit")).toBeNull();
  expect(await ask("/auth/x?creator=theo")).toBeNull();
});

test("the page shows the rank and a share link, and the edit button only when editing is open", () => {
  const library: any[] = CREATORS.map((c) => ({ slug: `g-${c.x}`, title: "Game", tagline: "", authorHandle: c.authors?.[0] ?? c.x, sourceKind: "url", thumbnailUrl: null }));
  const ranking = rankCreators(library);
  const index = ranking.findIndex((e) => e.creator.x === "theo");
  const profile = withEdits(findProfile("theo")!, new Map());
  const render = (options = {}) => renderCreatorPageHtml(profile, ranking, index, ORIGIN, options);
  expect(render()).toContain(`<strong>#${index + 1}</strong> <span>of ${ranking.length} creators</span>`);
  const share = new URL(render().match(/href="(https:\/\/x\.com\/intent\/post[^"]+)"/)![1]!.replaceAll("&amp;", "&"));
  expect(share.searchParams.get("text")).toBe(`Theo Browne is #${index + 1} of ${ranking.length} browser game creators on CAPSLOCK`);
  expect(share.searchParams.get("url")).toBe(`${ORIGIN}/creators/theo`);
  expect(render()).not.toContain("Is this you?");
  expect(render({ canEdit: true })).toContain('href="/creators/theo/edit"');
  expect(render()).not.toContain("plays on CAPSLOCK");
  expect(render({ plays: new Map([["g-theo", 1234]]) })).toContain("<strong>1,234</strong>");
});

test("signing in asks X who it is, gives the access back and opens the form", async () => {
  const { ask, sqlite } = setup();
  const { start, back, calls, cookie } = await signIn(ask, "theo", { id: "42", username: "Theo" });
  const to = new URL(start.headers.get("location")!);
  expect(to.origin + to.pathname).toBe("https://x.com/i/oauth2/authorize");
  expect(to.searchParams.get("scope")).toBe("users.read tweet.read");
  expect(to.searchParams.get("code_challenge_method")).toBe("S256");
  expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/auth/x/callback`);
  expect(calls.map((c) => new URL(c.url).pathname)).toEqual(["/2/oauth2/token", "/2/users/me", "/2/oauth2/revoke"]);
  expect(calls[0]!.init.headers.authorization).toBe(`Basic ${btoa("client:secret")}`);
  expect(back.status).toBe(303);
  expect(back.headers.get("location")).toBe("/creators/theo/edit");
  for (const c of [...start.headers.getSetCookie(), ...back.headers.getSetCookie()]) {
    expect(c).toStartWith("__Host-");
    expect(c).toContain("HttpOnly; Secure; SameSite=Lax");
  }
  // The table must not hold anything that works as a cookie.
  expect(cookie).not.toContain((sqlite.query("SELECT token_hash AS h FROM creator_sessions").get() as any).h);
  const form = (await ask("/creators/theo/edit", { headers: { cookie } }))!;
  expect(form.status).toBe(200);
  expect(form.headers.get("cache-control")).toBe("no-store");
  expect(form.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  expect(await form.text()).toContain('<textarea id="bio"');
});

test("a sign-in that was forged, cancelled or refused opens nothing", async () => {
  const { ask, sqlite } = setup();
  const calls = fakeX({ id: "42", username: "theo" });
  const start = (await ask("/auth/x?creator=theo"))!;
  const cookie = cookies(start);
  const state = new URL(start.headers.get("location")!).searchParams.get("state");
  const where = async (query: string, c = cookie) => (await ask(`/auth/x/callback?${query}`, { headers: { cookie: c } }))!.headers.get("location");
  expect(await where("code=abc&state=wrong")).toBe("/creators/theo/edit?problem=expired");
  expect(await where(`code=abc&state=${state}`, "")).toBe("/creators");
  expect(await where(`error=access_denied&state=${state}`)).toBe("/creators/theo/edit?problem=cancelled");
  expect(calls.length).toBe(0);
  fakeX({ id: "42", username: "theo" }, 400);
  expect(await where(`code=abc&state=${state}`)).toBe("/creators/theo/edit?problem=failed");
  fakeX({});
  expect(await where(`code=abc&state=${state}`)).toBe("/creators/theo/edit?problem=failed");
  expect(sqlite.query("SELECT COUNT(*) AS n FROM creator_sessions").get()).toEqual({ n: 0 });
  // Only our own creators can be the page to return to.
  expect(await ask("/auth/x?creator=https://evil.example")).toBeNull();
});

test("only the owner of the handle can save, and only from our own form", async () => {
  const { ask, db } = setup();
  const other = await signIn(ask, "theo", { id: "7", username: "someoneelse" });
  expect((await save(ask, "theo", other.cookie, { bio: BIO }))!.status).toBe(403);
  const page = (await ask("/creators/theo/edit", { headers: { cookie: other.cookie } }))!;
  expect(page.status).toBe(403);
  expect(await page.text()).not.toContain("<textarea");

  const owner = await signIn(ask, "theo", { id: "42", username: "theo" });
  expect((await save(ask, "theo", owner.cookie, { bio: BIO }, "https://evil.example"))!.status).toBe(403);
  expect((await save(ask, "theo", "", { bio: BIO }))!.status).toBe(401);
  expect((await save(ask, "marclou", owner.cookie, { bio: BIO }))!.status).toBe(403);
  expect((await loadEdits(db)).size).toBe(0);
  const saved = (await save(ask, "theo", owner.cookie, { bio: BIO, website: "my-games.example.com" }))!;
  expect(saved.headers.get("location")).toBe("/creators/theo/edit?saved");
  expect(withEdits(findProfile("theo")!, await loadEdits(db))).toMatchObject({ summary: BIO, ownBio: true, site: "https://my-games.example.com/", ownSite: true });

  // The handle passed to another account.
  const next = await signIn(ask, "theo", { id: "99", username: "theo" });
  expect((await save(ask, "theo", next.cookie, { bio: `${BIO} Not me.` }))!.status).toBe(403);
  expect(await saveEdit(db, "theo", "99", "x", null)).toBe(false);
  expect((await loadEdits(db)).get("theo")!.bio).toBe(BIO);
});

test("signing out and running out of time both end the session", async () => {
  const { ask, sqlite } = setup();
  const { cookie } = await signIn(ask, "theo", { id: "42", username: "theo" });
  const signOut = (origin: string) => ask("/auth/sign-out?creator=theo", { method: "POST", headers: { cookie, origin } });
  const opens = async () => (await (await ask("/creators/theo/edit", { headers: { cookie } }))!.text()).includes("<textarea");
  expect((await signOut("https://evil.example"))!.status).toBe(403);
  expect(await opens()).toBe(true);
  sqlite.exec("UPDATE creator_sessions SET expires_at = expires_at - 700000000");
  expect(await opens()).toBe(false);
  sqlite.exec("UPDATE creator_sessions SET expires_at = expires_at + 700000000");
  expect(await opens()).toBe(true);
  expect((await signOut(ORIGIN))!.status).toBe(303);
  expect(await opens()).toBe(false);
});

test("empty fields bring our text back or hide the link, and unchanged text stays ours", async () => {
  const { ask, db } = setup();
  const { cookie } = await signIn(ask, "bruno_simon", { id: "5", username: "bruno_simon" });
  const profile = findProfile("bruno_simon")!;
  const shown = async () => withEdits(profile, await loadEdits(db));
  await save(ask, "bruno_simon", cookie, { bio: BIO, website: "" });
  expect((await shown()).summary).toBe(BIO);
  expect((await shown()).site).toBeUndefined();
  await save(ask, "bruno_simon", cookie, { bio: "", website: profile.site ?? "" });
  expect(await shown()).toMatchObject({ summary: profile.summary, ownBio: false, ownSite: false });
  await save(ask, "bruno_simon", cookie, { bio: profile.summary, website: profile.site ?? "" });
  expect((await shown()).ownBio).toBe(false);
});

test("a rejected change keeps what was typed and cannot break the page", async () => {
  const { ask, db } = setup();
  const { cookie } = await signIn(ask, "theo", { id: "42", username: "theo" });
  const res = (await save(ask, "theo", cookie, { bio: "</textarea><script>x</script>", website: "javascript:alert(1)" }))!;
  expect(res.status).toBe(422);
  const html = await res.text();
  expect(html).not.toContain("<script>x");
  expect(html).toContain("&lt;/textarea&gt;");
  expect(html).toContain('id="website-error"');
  expect((await loadEdits(db)).size).toBe(0);
});

test("the text and the website are checked", () => {
  expect(checkBio("too short").ok).toBe(false);
  expect(checkBio("a".repeat(MAX_BIO + 1)).ok).toBe(false);
  expect(checkBio("Buy my course at https://spam.example right now").ok).toBe(false);
  expect(checkBio("  I make   games\nin my\u202e spare time.  ")).toEqual({ ok: true, value: "I make games in my spare time." });
  for (const bad of ["javascript:alert(1)", "http://example.com", "https://user:pw@example.com", "https://127.0.0.1", "https://localhost", "https://example.com:8443", "not a site"]) {
    expect([bad, checkWebsite(bad).ok]).toEqual([bad, false]);
  }
  expect(checkWebsite("example.com")).toEqual({ ok: true, value: "https://example.com/" });
  // Every text we wrote fits the form, so a creator can start from it.
  for (const p of CREATOR_PROFILES) expect([p.x, checkBio(p.summary).ok]).toEqual([p.x, true]);
  for (const p of CREATOR_PROFILES) if (p.site) expect(checkWebsite(p.site)).toEqual({ ok: true, value: p.site });
});

test("pages work before the tables exist", async () => {
  const broken: any = { prepare: () => ({ all: async () => { throw new Error("no such table"); } }) };
  expect((await loadEdits(broken)).size).toBe(0);
});
