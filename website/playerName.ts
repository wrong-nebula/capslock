import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from 'obscenity';

const MAX_LENGTH = 20;
const MIN_LENGTH = 2;

const profanity = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

/** Hate and self-harm terms the library misses. Matched anywhere in the name. */
const BLOCKED_ANYWHERE = [
  'hitler', 'nazi', 'kkk', 'siegheil', 'heilh', 'gestapo', '1488', 'whitepower', 'holocaust',
  'wetback', 'raghead', 'towelhead', 'beaner', 'gook', 'golliwog', 'jihadi',
  'pedo', 'paedo', 'molest', 'killyourself', 'killurself', 'suicide', 'schoolshoot',
];

/** Terms that also occur inside ordinary words, so they only match as a whole word. */
const BLOCKED_WORDS = new Set(['spic', 'coon', 'paki', 'kys', 'isis', 'heil', 'rape', 'negro', 'gyp', 'neger', 'puta', 'nonce']);

/** Names that would impersonate the site or ping a whole Discord server when pasted. */
const RESERVED = new Set([
  'capslock', 'capslockrun', 'admin', 'administrator', 'mod', 'moderator', 'official', 'staff', 'support',
  'system', 'root', 'security', 'everyone', 'here', 'channel', 'null', 'undefined', 'anonymous',
]);

/** Ordinary words the library flags because of what they contain. */
const ALLOWED = /shiitake|cockpit|cocktail|peacock|hancock|swish|pushit/g;

function unleet(input: string): string {
  const map: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g' };
  return input.replace(/[0-9]/g, (d) => map[d] ?? d);
}

function isOffensive(name: string): boolean {
  const lower = name.toLowerCase();
  const words = lower.split(/[_.-]+/).filter(Boolean);
  const joined = words.join('');
  const squeezed = unleet(joined).replace(/(.)\1+/g, '$1');

  if (BLOCKED_ANYWHERE.some((t) => joined.includes(t) || unleet(joined).includes(t))) return true;
  if (BLOCKED_ANYWHERE.some((t) => !/(.)\1/.test(t) && squeezed.includes(t))) return true;
  for (const word of [...words, joined]) {
    const bare = word.replace(/\d+$/, '');
    if (BLOCKED_WORDS.has(word) || BLOCKED_WORDS.has(bare) || BLOCKED_WORDS.has(unleet(word))) return true;
  }

  const candidates = [lower];
  // Only rejoin names that look deliberately split up ("f_u_c_k"), so "swish_it" stays fine.
  if (words.length > 1 && (words.some((w) => w.length === 1) || words.every((w) => w.length <= 2))) {
    candidates.push(joined);
  }
  return candidates.some((c) => profanity.hasMatch(c.replace(ALLOWED, ' ')));
}

/** For free text such as titles. Checks word by word, so neighbouring words cannot combine into a match. */
export function hasBlockedLanguage(text: string): boolean {
  return text.split(/[^A-Za-z0-9]+/).some((word) => word.length > 1 && isOffensive(word));
}

export type PlayerNameResult = { ok: true; name: string } | { ok: false; error: string };

/** ASCII-only by design: rules out lookalike letters, invisible characters, and pasted links. */
export function checkPlayerName(raw: unknown): PlayerNameResult {
  const name = typeof raw === 'string' ? raw.trim().replace(/^@/, '') : '';
  if (name.length < MIN_LENGTH || name.length > MAX_LENGTH) {
    return { ok: false, error: `Use a name between ${MIN_LENGTH} and ${MAX_LENGTH} characters.` };
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) {
    return { ok: false, error: 'Use only letters, numbers, dashes, and underscores in your name.' };
  }
  const compact = name.toLowerCase().replace(/[_-]/g, '');
  if (RESERVED.has(compact) || compact.includes('capslock') || isOffensive(name)) {
    return { ok: false, error: 'That name is not available. Try another one.' };
  }
  return { ok: true, name };
}
