/** The film's clock, in seconds, and its words. Every scene reads its times from here. */
import { AIRPORTS, at, overall, percent } from '../flights.ts';

/** When things happen. One board goes through all of it. */
export const T = {
  meet: 3.3, hold: 4.1, run: 5.1, leap: 7, land: 8.5, bars: 8.8,
  climb: 11.2, top: 12, tap: 13.9, split: 14.3, ticks: 17, aha: 19.1, down: 20,
  fold: 21.3, grab: 22.5, throw: 24.5, wall: 26.9, stage: 27.5,
  slide2: 30, slide3: 32.2, pull: 34.7, hurl: 36.1, cut: 36.9, hang: 38.2, unroll: 38.5,
  sit: 40.4, press: 42.2, share: 43.2, rest: 45.6, end: 49,
} as const;

const five = AIRPORTS.every((airport) => at('Alaska', airport).rate < at('America West', airport).rate);
if (!five || overall('America West').rate >= overall('Alaska').rate) throw new Error('The film says America West is ahead in total and Alaska at every airport, and the flights do not.');

export const BEATS = [
  { id: 'open', name: 'Meet', from: 0, to: 4.9, h: '', s: '' },
  { id: 'jump', name: 'Jump in', from: 5.2, to: 9.4, h: 'Jump in together.', s: 'You and an agent, on the same charts.' },
  { id: 'ask', name: 'Ask', from: 9.8, to: 13.6, h: 'Ask it something.', s: `Which airline is late less often? America West, says the total: ${percent(overall('America West').rate)} against ${percent(overall('Alaska').rate)}.` },
  { id: 'look', name: 'Look closer', from: 14, to: 18.5, h: 'Look closer.', s: 'The agent splits the total by airport, where you can see it happen.' },
  { id: 'aha', name: 'Aha', from: 18.9, to: 24.9, h: 'Aha!', s: 'Alaska is late less often at all five airports. The total said the opposite.' },
  { id: 'room', name: 'Present', from: 27.2, to: 35.6, h: 'Throw it to the room.', s: 'The steps you took are the slides, and the chart on them still works.' },
  { id: 'blog', name: 'Publish', from: 38.2, to: 45.4, h: 'Then to everyone.', s: 'The same steps become an article. Press a word, and its chart answers.' },
  { id: 'rest', name: 'The end', from: 47.3, to: Infinity, h: '', s: '' },
] as const;

/** The sky of each act, from the time it starts to turn. Dark skies take light words. */
export const SKIES: readonly (readonly [from: number, to: number, colour: string, dark: boolean])[] = [
  [0, 0, '#f6f1e7', false],
  [7.1, 8.3, '#5b3cc0', true],
  [18.9, 19.3, '#ffc700', false],
  [24.75, 24.95, '#5b3cc0', true],
  [25.1, 25.8, '#121018', true],
  [36.88, 36.9, '#ddd3fb', false],
  [45, 46.6, '#f6f1e7', false],
];
