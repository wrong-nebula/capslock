import { expect, test } from "bun:test";
import { renderHomeApp } from "../website/homePage";
import { renderInstallDrawer } from "../website/installDrawer";
import { LAUNCH_LOCK, MAX_ANSWER_LENGTH, SHARE_QUESTIONS, buildSharePost } from "../website/src/data/launch";
import { isCapslockUrl, mentionsCapslock, readXPost } from "../website/xPost";

const oembed = (body: string, author = "jack") => ({
  author_url: `https://x.com/${author}`,
  html: `<blockquote class="twitter-tweet"><p lang="en" dir="ltr">${body}</p>&mdash; capslock fan (@${author}) <a href="https://x.com/${author}/status/20">March 21, 2006</a></blockquote>`,
});
const link = (id: string) => `<a href="https://t.co/${id}">https://t.co/${id}</a>`;
const redirectsTo = (location: string) =>
  (async () => new Response(null, { status: 301, headers: { location } })) as unknown as typeof fetch;
const offline = (async () => {
  throw new Error("offline");
}) as unknown as typeof fetch;

test("the author comes from X, not from the pasted link", () => {
  expect(readXPost(oembed("hello"))?.handle).toBe("jack");
  expect(readXPost({ html: "<p>CAPSLOCK</p>" })).toBeNull();
});

test("a post counts when it names CAPSLOCK or links to it", async () => {
  expect(await mentionsCapslock(readXPost(oembed("Trying CAPSLOCK today"))!, offline)).toBe(true);
  expect(await mentionsCapslock(readXPost(oembed(`Try this ${link("abc")}`))!, redirectsTo("https://capslock.run/"))).toBe(true);
  expect(await mentionsCapslock(readXPost(oembed(`Try this ${link("abc")}`))!, redirectsTo("https://capslock.run/?v=3"))).toBe(true);
});

test("other links, other posts and the author's own name do not count", async () => {
  expect(await mentionsCapslock(readXPost(oembed(`A video ${link("abc")}`))!, redirectsTo("https://twitter.com/a/status/1/video/1"))).toBe(false);
  expect(await mentionsCapslock(readXPost(oembed("just setting up my twttr"))!, offline)).toBe(false);
  expect(await mentionsCapslock(readXPost(oembed(link("abc")))!, offline)).toBe(false);
  expect(isCapslockUrl("https://capslock.run.example.com/")).toBe(false);
});

test("the homepage and the drawer follow the launch lock", () => {
  const home = renderHomeApp(300, []);
  expect(home.includes("Post on X to unlock")).toBe(LAUNCH_LOCK);
  expect(home.includes('href="/downloads/')).toBe(!LAUNCH_LOCK);
  const drawer = renderInstallDrawer({ title: "Game", portalUri: "capslock://play/game" } as any, (s) => s);
  expect(drawer.includes('id="install-gate"')).toBe(LAUNCH_LOCK);
  expect(drawer.includes('id="install-options" hidden')).toBe(LAUNCH_LOCK);
});

test("every answer becomes a different post that passes our own check", async () => {
  const [game] = SHARE_QUESTIONS;
  expect(buildSharePost(game, "  Hades ")).toBe("Hades. Getting CAPSLOCK to launch it with one key: https://capslock.run/?v=3");
  expect(buildSharePost(game, "Hades!")).toStartWith("Hades! Getting");
  for (const question of SHARE_QUESTIONS) {
    expect(buildSharePost(question, "x".repeat(MAX_ANSWER_LENGTH)).length).toBeLessThanOrEqual(280);
    expect(await mentionsCapslock(readXPost(oembed(buildSharePost(question, "Hades")))!, offline)).toBe(true);
  }
});

test("there is no post without a real answer", () => {
  for (const answer of ["", "   ", "...", "?!"]) expect(buildSharePost(SHARE_QUESTIONS[0], answer)).toBe("");
  for (const answer of ["原神", "🎮", "2048"]) expect(buildSharePost(SHARE_QUESTIONS[0], answer)).not.toBe("");
});
