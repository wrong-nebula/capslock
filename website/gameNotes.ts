/** Games whose pages do not offer "Remix in Clay". Their makers are in the January 2027 creator trial and never asked for it. */
const NO_REMIX = new Set(['sprout-valley', 'polytrack', 'a-dance-of-fire-and-ice', 'die-in-the-dungeon-classic', 'shapez-io']);

export const offersRemix = (slug: string) => !NO_REMIX.has(slug);

/** Shown on touch screens only, for games whose browser version does not work well there. Each one was tried on a phone-sized screen. */
const PHONE_NOTES: Record<string, string> = {
  'a-dance-of-fire-and-ice': 'The browser version is not made for phones. Play it on a computer, or get the phone app below.',
  'die-in-the-dungeon-classic': 'This game is not made for phones. It plays best on a computer.',
  'shapez-io': 'The browser version does not run on phones. Play it on a computer, or get the phone app below.',
};

export const phoneNote = (slug: string): string | null => (Object.hasOwn(PHONE_NOTES, slug) ? PHONE_NOTES[slug] : null);
