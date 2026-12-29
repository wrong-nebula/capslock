interface AssetServer {
  fetch(request: Request): Promise<Response>;
}

/**
 * Serves /assets/*, whose filenames change with every build.
 *
 * For a minute or two around a deploy, a saved homepage can ask for the previous build's files, and a new
 * homepage can reach a server that still has the old build. Both used to get a 404 that browsers keep for a
 * year, which left the page without working buttons. Send this build's file instead, and never let that
 * answer be saved under the other build's name.
 */
export async function servePageAsset(request: Request, assets: AssetServer): Promise<Response> {
  const found = await assets.fetch(request);
  if (found.status !== 404) return found;

  const url = new URL(request.url);
  const type = /^\/assets\/index-[\w-]+\.(js|css)$/.exec(url.pathname)?.[1];
  if (type) {
    const home = await assets.fetch(new Request(`${url.origin}/`));
    const current = home.ok && new RegExp(`/assets/index-[\\w-]+\\.${type}(?=")`).exec(await home.text())?.[0];
    if (current) {
      const file = await assets.fetch(new Request(url.origin + current, { method: request.method }));
      if (file.ok) return unsaved(file);
    }
  }
  return unsaved(found);
}

function unsaved(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set('cache-control', 'no-store');
  headers.delete('etag');
  return new Response(res.body, { status: res.status, headers });
}
