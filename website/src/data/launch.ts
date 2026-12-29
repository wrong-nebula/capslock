/**
 * Early launch: people post about CAPSLOCK on X, or use a friend's invite, before the site shows them a download.
 * Set this to false to open downloads to everyone. The homepage, the modal and the play page drawer all follow it.
 * The files under /downloads and the install scripts stay public, because the install commands need them.
 */
export const LAUNCH_LOCK = true;

/** Saved in the browser once someone has a pass. The play page drawer reads the same key. */
export const PASS_STORAGE_KEY = 'capslock.earlyAccessPass.v1';

/** Opens the homepage with the share step already showing. */
export const UNLOCK_PATH = '/?unlock=1#download';

/**
 * X saves a link's preview for about a week, so a changed preview image only shows on an address it hasn't seen.
 * Raise the number whenever the homepage preview changes.
 */
const SITE_LINK = 'https://capslock.run/?v=3';

/**
 * People answer in their own words, because X treats many near-identical posts as spam.
 * Each question has to make sense to someone who has not installed CAPSLOCK yet.
 */
export const SHARE_QUESTIONS = [
  {
    id: 'game',
    label: 'Game',
    question: 'What are you playing right now?',
    ending: `Getting CAPSLOCK to launch it with one key: ${SITE_LINK}`,
  },
  {
    id: 'friend',
    label: 'Friend',
    question: 'Who do you play with?',
    ending: `Getting CAPSLOCK so we can play together: ${SITE_LINK}`,
  },
  {
    id: 'favorite',
    label: 'Favorite',
    question: "What's your favorite game ever?",
    ending: `Getting CAPSLOCK for my games: ${SITE_LINK}`,
  },
] as const;

export type ShareQuestion = (typeof SHARE_QUESTIONS)[number];

/** Leaves room for the ending within the 280 characters of a post. */
export const MAX_ANSWER_LENGTH = 180;

/** The whole post, or an empty string until there is an answer. */
export function buildSharePost(question: ShareQuestion, answer: string): string {
  const said = answer.trim().replace(/\s+/g, ' ');
  if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(said)) return '';
  return `${said}${/[.!?…]$/.test(said) ? '' : '.'} ${question.ending}`;
}

export const shareIntentUrl = (post: string) => `https://x.com/intent/tweet?text=${encodeURIComponent(post)}`;
