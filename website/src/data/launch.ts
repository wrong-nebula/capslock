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

const SHARE_TEXT =
  'I just got early access to CAPSLOCK: one key to launch web & Steam games and hop into private squad voice. https://capslock.run';

/** For people who got in without posting, offered once their download starts. */
export const SHARE_INTENT_URL = `https://x.com/intent/tweet?text=${encodeURIComponent(SHARE_TEXT)}`;
