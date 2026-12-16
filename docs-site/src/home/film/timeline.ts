/** When things happen in the film, in beats. One beat is about half a screen of scrolling. */
export const T = {
  made: 0.9,
  dead: 2.35,
  think: 3.75,
  word: 5.2,
  c: 6.5,
  h: 9.1,
  a: 12.0,
  turn: 14.9,
  r: 17.7,
  t: 21.0,
  limit: 24.0,
  chain: 25.7,
  end: 28.0,
  layers: 29.2,
  last: 32.4,
} as const;

export const CHAPTER_IDS = [
  'made', 'dead', 'think', 'word', 'c', 'h', 'a', 'turn', 'r', 't', 'limit', 'chain', 'finale',
] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

/** The letter a chapter belongs to. */
export const LETTER: Partial<Readonly<Record<ChapterId, string>>> = {
  c: 'C', h: 'H', a: 'A', turn: 'A', r: 'R', t: 'T',
};

/** Which caption is on screen when. `hero` is the opening headline. */
export const CHAPTERS: readonly (readonly [ChapterId | 'hero', number, number])[] = [
  ['hero', 0, 0.85],
  ['made', T.made, T.dead - 0.05],
  ['dead', T.dead, T.think - 0.05],
  ['think', T.think, T.word - 0.05],
  ['word', T.word, T.c - 0.05],
  ['c', T.c, T.h - 0.05],
  ['h', T.h, T.a - 0.05],
  ['a', T.a, T.turn - 0.05],
  ['turn', T.turn, T.r - 0.05],
  ['r', T.r, T.t - 0.05],
  ['t', T.t, T.limit - 0.05],
  ['limit', T.limit, T.chain - 0.05],
  ['chain', T.chain, T.end - 0.02],
  ['finale', T.end, 1e9],
];

const WHOLE: readonly ChapterId[] = ['limit', 'chain', 'finale'];

/** The page's one line. Each part lights while the film is showing what it stands for. */
export const LINE: readonly { readonly text: string; readonly on: readonly ChapterId[] }[] = [
  { text: 'Build charts', on: ['word', 'c', ...WHOLE] },
  { text: 'you can', on: ['a', 'turn', 'r', ...WHOLE] },
  { text: 'think with.', on: ['think', 'h', 't', ...WHOLE] },
];

/** The stops on the scrubber. */
export const RAIL: readonly { readonly label: string; readonly at: number; readonly letter: boolean }[] = [
  { label: 'Why', at: T.made + 0.1, letter: false },
  { label: 'C', at: T.c + 0.12, letter: true },
  { label: 'H', at: T.h + 0.12, letter: true },
  { label: 'A', at: T.a + 0.12, letter: true },
  { label: 'R', at: T.r + 0.12, letter: true },
  { label: 'T', at: T.t + 0.12, letter: true },
  { label: 'Limit', at: T.limit + 0.1, letter: false },
];

/** The frame each caption holds when motion is reduced. */
export const STILLS: Readonly<Record<ChapterId, number>> = {
  made: T.dead - 0.1,
  dead: T.think - 0.45,
  think: T.word - 0.2,
  word: T.c - 0.2,
  c: T.h - 0.25,
  h: T.a - 0.2,
  a: T.turn - 0.25,
  turn: T.r - 0.2,
  r: T.t - 0.25,
  t: T.limit - 0.25,
  limit: T.chain - 0.15,
  chain: T.end - 0.15,
  finale: T.last,
};
