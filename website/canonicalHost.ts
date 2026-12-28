const SITE_HOST = 'capslock.run';

/** Scripts and apps call these, and not all of them follow a redirect. */
const SERVED_ON_ANY_HOST = /^\/(api|sdk|downloads)\/|^\/install\.(sh|ps1)$/;

/** Sends www pages to the main address, so search engines see one copy of the site. */
export function canonicalRedirect(request: Request): Response | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null;
  const url = new URL(request.url);
  if (url.hostname !== `www.${SITE_HOST}` || SERVED_ON_ANY_HOST.test(url.pathname)) return null;
  return Response.redirect(`https://${SITE_HOST}${url.pathname}${url.search}`, 301);
}
