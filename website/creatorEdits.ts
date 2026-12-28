import type { CreatorProfile } from './creatorProfiles';
import { hasBlockedLanguage } from './playerName';
import type { D1DatabaseLike } from './registry';

export const MIN_BIO = 20;
export const MAX_BIO = 300;
const MAX_WEBSITE = 200;

/** NULL keeps our text. An empty website hides the link. */
export interface CreatorEdit {
  bio: string | null;
  website: string | null;
  updatedAt: number;
}

/** Edits by lowercase X handle. */
export type CreatorEdits = Map<string, CreatorEdit>;

/** A profile with its creator's own changes on top. */
export interface ShownProfile extends CreatorProfile {
  ownBio?: boolean;
  ownSite?: boolean;
  /** Day of the last change to anything on the page. */
  updated: string;
}

export async function loadEdits(db: D1DatabaseLike | undefined): Promise<CreatorEdits> {
  if (!db) return new Map();
  try {
    const { results } = await db
      .prepare('SELECT x_handle, bio, website, updated_at FROM creator_edits')
      .all<{ x_handle: string; bio: string | null; website: string | null; updated_at: number }>();
    return new Map(results.map((r) => [r.x_handle, { bio: r.bio, website: r.website, updatedAt: r.updated_at }]));
  } catch {
    return new Map(); // Every page still has the text we wrote.
  }
}

export function withEdits(profile: CreatorProfile, edits: CreatorEdits): ShownProfile {
  const edit = edits.get(profile.x.toLowerCase());
  if (!edit) return { ...profile, updated: profile.checked };
  const day = new Date(edit.updatedAt).toISOString().slice(0, 10);
  return {
    ...profile,
    summary: edit.bio ?? profile.summary,
    site: edit.website === null ? profile.site : edit.website || undefined,
    ownBio: edit.bio !== null,
    ownSite: Boolean(edit.website),
    updated: day > profile.checked ? day : profile.checked,
  };
}

/** False when another X account made the first change to this page. */
export async function isPageOwner(db: D1DatabaseLike, handle: string, xId: string): Promise<boolean> {
  const row = await db.prepare('SELECT x_id FROM creator_edits WHERE x_handle = ?').bind(handle.toLowerCase()).first<{ x_id: string }>();
  return !row || row.x_id === xId;
}

/** Returns false if the page belongs to another X account. */
export async function saveEdit(
  db: D1DatabaseLike,
  handle: string,
  xId: string,
  bio: string | null,
  website: string | null
): Promise<boolean> {
  const saved = await db
    .prepare(
      `INSERT INTO creator_edits (x_handle, x_id, bio, website, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT(x_handle) DO UPDATE SET bio = excluded.bio, website = excluded.website, updated_at = excluded.updated_at
       WHERE creator_edits.x_id = excluded.x_id
       RETURNING x_handle`
    )
    .bind(handle.toLowerCase(), xId, bio, website, Date.now())
    .first();
  return saved !== null;
}

type Checked = { ok: true; value: string } | { ok: false; error: string };

/** One paragraph of plain text. Characters that reorder or hide text are dropped. */
export function checkBio(raw: string): Checked {
  const value = raw
    .normalize('NFC')
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, '')
    .trim();
  const length = [...value].length;
  if (length < MIN_BIO || length > MAX_BIO) return { ok: false, error: `Write between ${MIN_BIO} and ${MAX_BIO} characters about yourself.` };
  if (/https?:|www\./i.test(value)) return { ok: false, error: 'Put your link in the website field, not in the text.' };
  if (hasBlockedLanguage(value)) return { ok: false, error: 'Some of these words are not allowed here. Try other ones.' };
  return { ok: true, value };
}

export function checkWebsite(raw: string): Checked {
  const typed = raw.trim();
  if (!typed) return { ok: true, value: '' };
  const error = 'Enter a full website address, such as https://example.com.';
  let site: URL;
  try {
    site = new URL(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`);
  } catch {
    return { ok: false, error };
  }
  // A name ending in letters rules out bare IP addresses and local names.
  if (site.protocol !== 'https:' || site.username || site.password || site.port || !/\.([a-z]{2,}|xn--[a-z0-9-]+)$/.test(site.hostname)) {
    return { ok: false, error };
  }
  if (site.href.length > MAX_WEBSITE) return { ok: false, error: `Use an address under ${MAX_WEBSITE} characters.` };
  if (hasBlockedLanguage(site.hostname)) return { ok: false, error: 'That website cannot be used here.' };
  return { ok: true, value: site.href };
}
