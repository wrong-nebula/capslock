import { expect, test } from "bun:test";
import { servePageAsset } from "../website/pageAssets";

const YEAR = "public, max-age=31536000, immutable";
const FILES: Record<string, [string, string]> = {
  "/": ["text/html", '<script src="/assets/index-New_1-a.js"></script><link href="/assets/index-New2.css">'],
  "/assets/index-New_1-a.js": ["text/javascript", "new js"],
  "/assets/index-New2.css": ["text/css", "new css"],
};
const server = (files = FILES) => ({
  fetch: async (req: Request) => {
    const file = files[new URL(req.url).pathname];
    const headers = { "cache-control": YEAR, "content-type": file?.[0] ?? "text/html" };
    return new Response(file?.[1] ?? "not found", { status: file ? 200 : 404, headers });
  },
});
const ask = async (path: string, files = FILES) => {
  const res = await servePageAsset(new Request(`https://capslock.run${path}`), server(files));
  return [res.status, res.headers.get("content-type"), res.headers.get("cache-control"), await res.text()];
};

test("a file from this build is sent as it is and can be saved", async () => {
  expect(await ask("/assets/index-New2.css")).toEqual([200, "text/css", YEAR, "new css"]);
});

test("a page from another build gets this build's file, without saving it under the wrong name", async () => {
  expect(await ask("/assets/index-Old9.js")).toEqual([200, "text/javascript", "no-store", "new js"]);
  expect(await ask("/assets/index-Old9.css")).toEqual([200, "text/css", "no-store", "new css"]);
});

test("anything else that is missing stays a 404 that nobody saves", async () => {
  for (const path of ["/assets/other.js", "/assets/index-Old9.map", "/assets/x/index-Old9.js"]) {
    expect((await ask(path)).slice(0, 3)).toEqual([404, "text/html", "no-store"]);
  }
  expect((await ask("/assets/index-Old9.js", { "/": ["text/html", "no script"] }))[0]).toBe(404);
});
