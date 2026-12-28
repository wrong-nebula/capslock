import { AI_MADE_CHECKED } from './aiMade';
import type { FeedGameItem } from './registry';

export interface Creator {
  /** X handle, without the @. */
  x: string;
  github?: string;
  /** Author handles this person has in the catalog, when they differ from the X handle. */
  authors?: string[];
}

export interface RankedCreator {
  creator: Creator;
  /** Best placed first. */
  games: FeedGameItem[];
  remixes: FeedGameItem[];
  points: number;
}

/**
 * Makers whose X account was confirmed by the game itself, their itch.io or GameHunt page, or their own site.
 * A GitHub account is listed only when it names that X account, or when the game or the maker's own site points to it.
 * A matching name alone is not enough: github.com/theo, for example, is not the person behind x.com/theo.
 */
export const CREATORS: Creator[] = [
  { x: '0waxwing', authors: ['waxwing0'] },
  { x: '0xnickonchain' },
  { x: '7thbeat', authors: ['fizzd'] },
  { x: 'Adidotdev' },
  { x: 'alartsf', authors: ['alarts'] },
  { x: 'alexandr_wang' },
  { x: 'Alexxcastlee' },
  { x: 'alg0rat', authors: ['algorat'] },
  { x: 'AlleyBo55', github: 'AlleyBo55' },
  { x: 'aniketjart' },
  { x: 'AnonymouseFilms' },
  { x: 'asadbek' },
  { x: 'askKlaus' },
  { x: 'AsumaCodes', github: 'asumacodes' },
  { x: 'audiinidesign' },
  { x: 'bheeminsane' },
  { x: 'BlendiByl' },
  { x: 'brandongalang', github: 'brandongalang' },
  { x: 'bruno_simon', github: 'brunosimon', authors: ['brunosimon'] },
  { x: 'builditiwill' },
  { x: 'Buraclaude' },
  { x: 'Coldoggo', authors: ['paranoidhawk'] },
  { x: 'coolomgames', authors: ['coolom-games'] },
  { x: 'cubee_cb', authors: ['cubeegames'] },
  { x: 'danielben' },
  { x: 'DanSanchez' },
  { x: 'DarrenMills' },
  { x: 'davidtopolansky' },
  { x: 'dazlog', authors: ['daz'] },
  { x: 'debakar_roy', github: 'debakarr' },
  { x: 'Deepusleepy' },
  { x: 'dhaniyaluu' },
  { x: 'Dimillian', github: 'Dimillian' },
  { x: 'Diogomotapinto' },
  { x: 'earthtojake', github: 'earthtojake', authors: ['swingverse'] },
  { x: 'ediz_mercan', github: 'EddizEge' },
  { x: 'ej3mplo' },
  { x: 'ExtrudeGStudio' },
  { x: 'F1nn_2010' },
  { x: 'Fanfulladev' },
  { x: 'FaZeBloo' },
  { x: 'flxrnc', github: 'flxrnc' },
  { x: 'FrancescoRenziA' },
  { x: 'freaktopusWho' },
  { x: 'frederico' },
  { x: 'freinicke' },
  { x: 'FRONIX_alpha' },
  { x: 'FTManagerGame' },
  { x: 'fxa90id' },
  { x: 'gabrielecirulli', github: 'gabrielecirulli' },
  { x: 'glnarayanan', github: 'glnarayanan' },
  { x: 'goodboygalaxy' },
  { x: 'graebor' },
  { x: 'gregkarber', authors: ['gtkarber'] },
  { x: 'gremlinlabs' },
  { x: 'Haruk9an' },
  { x: 'HenriqueLisako1' },
  { x: 'HodTzdaka' },
  { x: 'HosamAPK' },
  { x: 'hridyaagrawal' },
  { x: 'IceColdBlood1', authors: ['icecoldblood'] },
  { x: 'igorwebdotdev' },
  { x: 'iShahriarsajeeb' },
  { x: 'jamesjessian', authors: ['jamesrobinson'] },
  { x: 'JaydenDavisNC' },
  { x: 'jhello26' },
  { x: 'johnpaulddg' },
  { x: 'joshdbirdwell' },
  { x: 'Kemonocept' },
  { x: 'kevin_t_ngo', github: 'kevintngo' },
  { x: 'kian_xyz' },
  { x: 'kilianbarrera', github: 'kilianbarrera' },
  { x: 'kitsutoma1345' },
  { x: 'KodubDev', authors: ['kodub'] },
  { x: 'krishhgg', github: 'krishhgg' },
  { x: 'leonis_ai_' },
  { x: 'lorenagmontes' },
  { x: 'lusionltd', authors: ['lusion'] },
  { x: 'MachicolationGa' },
  { x: 'ManuAGI01' },
  { x: 'marclou', github: 'marclou' },
  { x: 'matt_npl' },
  { x: 'mattshumer_', authors: ['mattshumer'] },
  { x: 'maxbittker', github: 'MaxBittker' },
  { x: 'mindblown_ai' },
  { x: 'mizugame_22' },
  { x: 'Moonlite_Sol' },
  { x: 'Morax_Hub' },
  { x: 'ncasenmare', github: 'ncase', authors: ['ncase'] },
  { x: 'nealagarwal', github: 'nealagarwal', authors: ['nealfun'] },
  { x: 'NetworkChuck' },
  { x: 'niclasvestlund' },
  { x: 'niebedepodawac', authors: ['adeptus7'] },
  { x: 'nihdao' },
  { x: 'NilsEdison' },
  { x: 'ninja_muffin99', github: 'ninjamuffin99', authors: ['ninja-muffin24'] },
  { x: 'nivrad00', github: 'Nivrad00' },
  { x: 'noelcody' },
  { x: 'NotSeeker47' },
  { x: 'nurasyrof', github: 'nurasyrof' },
  { x: 'oceanheart_ai' },
  { x: 'OfficialSSFresh' },
  { x: 'opdgame' },
  { x: 'paul_and_viv', authors: ['paulandviv'] },
  { x: 'picogram_art', authors: ['picogram'] },
  { x: '_pingcheng', github: 'pingcheng' },
  { x: 'QuietLeverag3' },
  { x: 'RoelofLoots' },
  { x: 'ronkad_official', authors: ['ronkad'] },
  { x: 'rublychan' },
  { x: 'RuHRabin', github: 'RuHRabin' },
  { x: 'RyanSael' },
  { x: 'serenitrove', authors: ['alfredncy'] },
  { x: 'sharifhsn', github: 'sharifhsn' },
  { x: 'spelkollektiv', authors: ['spelkollektivet'] },
  { x: 'stevekimoi' },
  { x: 'SYM1001' },
  { x: 'teambeanloop' },
  { x: 'Tekgu92' },
  { x: 'tenarrowsgames' },
  { x: 'teslanacho' },
  { x: 'thejaspel1', authors: ['thejaspel'] },
  { x: 'theo', github: 't3dotgg' },
  { x: 'theozguratillay', github: 'theozguratillay' },
  { x: 'timothytech2025' },
  { x: 'TimSheinman', authors: ['owlskip-games'] },
  { x: 'tobspr', github: 'tobspr' },
  { x: 'TuquitoSlo' },
  { x: 'Unept', authors: ['unept'] },
  { x: 'uwemaurer' },
  { x: 'venkatchm' },
  { x: 'vib3coded', github: 'Vib3coded' },
  { x: 'xikhar', github: 'xikhar' },
  { x: 'YanqingCheng', github: 'yanqingcheng' },
  { x: 'yegor' },
  { x: 'ZeFrost', authors: ['zefrost'] },
  { x: 'zephybite', github: 'zephyo', authors: ['zephyo'] },
  { x: 'zeyu1337' },
];

const creatorByAuthor = new Map(
  CREATORS.flatMap((creator) => (creator.authors ?? [creator.x]).map((author) => [author, creator] as const))
);

/** Finds a creator by the author handle a game has in the catalog. */
export function findCreatorByAuthor(authorHandle: string): Creator | null {
  return creatorByAuthor.get(authorHandle) ?? null;
}

/** Clay remixes carry "-remix-" in their address. Clay does not say publicly what they were made from. */
export function isRemix(game: FeedGameItem): boolean {
  return game.sourceKind === 'clay' && /-remix(-|$)/.test(game.slug);
}

/**
 * Expects the whole library, best placed game first. A game earns 100 points at the top of the list and close to
 * 0 at the bottom, and a creator's points add up, so both making a hit and making several games count.
 */
export function rankCreators(library: FeedGameItem[]): RankedCreator[] {
  const ranked = new Map<Creator, RankedCreator>();
  library.forEach((game, index) => {
    const creator = creatorByAuthor.get(game.authorHandle);
    if (!creator) return;
    const entry = ranked.get(creator) ?? { creator, games: [], remixes: [], points: 0 };
    (isRemix(game) ? entry.remixes : entry.games).push(game);
    entry.points += 100 * (1 - index / library.length);
    ranked.set(creator, entry);
  });
  // The sort is stable, so equal points keep the order of each creator's best placed game.
  return [...ranked.values()].sort((a, b) => b.points - a.points);
}

/**
 * The day the ranking last changed, as YYYY-MM-DD: the newest game change in the library, or the last check of the
 * AI-made labels. Clay games are left out because the live Clay feed can date a game to the moment it was read.
 */
export function rankingUpdatedOn(library: FeedGameItem[]): string {
  const newest = library.reduce((max, g) => (g.sourceKind === 'clay' ? max : Math.max(max, g.updatedAt || 0)), 0);
  const day = new Date(newest).toISOString().slice(0, 10);
  return day > AI_MADE_CHECKED ? day : AI_MADE_CHECKED;
}
