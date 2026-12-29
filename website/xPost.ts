export interface XPost {
  /** Who wrote the post. X ignores the name in a pasted link, so this never comes from the link. */
  handle: string;
  text: string;
  /** X replaces every link in a post with a t.co address. */
  shortLinks: string[];
}

const MAX_LINKS_CHECKED = 4;

/** Reads the answer from X's public oEmbed address. */
export function readXPost(oembed: { html?: string; author_url?: string }): XPost | null {
  const handle = /^https:\/\/(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/?$/.exec(oembed.author_url ?? '')?.[1];
  const body = /<p\b[^>]*>([\s\S]*?)<\/p>/i.exec(oembed.html ?? '')?.[1];
  if (!handle || body === undefined) return null;
  return {
    handle,
    text: body.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ''),
    shortLinks: [...new Set(body.match(/https:\/\/t\.co\/[A-Za-z0-9]+/g) ?? [])],
  };
}

export function isCapslockUrl(raw: string | null): boolean {
  try {
    return /^(?:www\.)?capslock\.run$/.test(new URL(raw ?? '').hostname);
  } catch {
    return false;
  }
}

/** True when the post names CAPSLOCK or links to it. A link to anything else does not count. */
export async function mentionsCapslock(post: XPost, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (/capslock/i.test(post.text)) return true;
  const targets = await Promise.all(
    post.shortLinks.slice(0, MAX_LINKS_CHECKED).map((link) =>
      fetcher(link, { method: 'HEAD', redirect: 'manual' })
        .then((res) => res.headers.get('location'))
        .catch(() => null)
    )
  );
  return targets.some(isCapslockUrl);
}
