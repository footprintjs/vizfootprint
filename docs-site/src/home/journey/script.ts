/** The film's clock, in seconds, and its words. Every scene reads its times from here. */
import { AIRPORTS, at, overall, percent } from '../flights.ts';

/** When things happen. One board goes through all of it. */
export const T = {
  meet: 3.3, hold: 4.1, run: 5.1, leap: 7, land: 8.5, bars: 8.8,
  climb: 11.2, top: 12, tap: 13.9, split: 14.3, ticks: 17, wow: 19.1, down: 20,
  fold: 21.3, grab: 22.5, throw: 24.5, wall: 26.9, stage: 27.5,
  slide2: 30, slide3: 32.2, pull: 34.7, hurl: 36.1, cut: 36.9, hang: 38.2, unroll: 38.5,
  sit: 40.5, press: 42, fly: 43.5, press2: 44.8, rates: 46, press3: 47.4, flights: 48.5, share: 50.4, zoom: 55.1, rest: 58.2, end: 61.5,
} as const;

const five = AIRPORTS.every((airport) => at('Alaska', airport).rate < at('America West', airport).rate);
if (!five || overall('America West').rate >= overall('Alaska').rate) throw new Error('The film says America West is ahead in total and Alaska at every airport, and the flights do not.');

export const BEATS = [
  { id: 'open', name: 'Meet', from: 0, to: 4.9, h: '', s: '' },
  { id: 'jump', name: 'Join', from: 5.2, to: 9.4, h: 'Jump in together.', s: 'You and an agent, on the same charts.' },
  { id: 'ask', name: 'Ask', from: 9.8, to: 13.6, h: 'Ask it something.', s: `Which airline is late less often? America West, says the total: ${percent(overall('America West').rate)} against ${percent(overall('Alaska').rate)}.` },
  { id: 'look', name: 'Look', from: 14, to: 18.5, h: 'Look closer.', s: 'The agent splits the total by airport, where you can see it happen.' },
  { id: 'wow', name: 'Wow', from: 18.9, to: 24.9, h: 'Wow!', s: 'Alaska is late less often at all five airports. The total said the opposite.' },
  { id: 'room', name: 'Present', from: 26.2, to: 28, h: 'Take it to the boardroom.', s: 'The steps you took are the slides, and the chart on them still works.' },
  { id: 'blog', name: 'Publish', from: 38.2, to: 41.1, h: 'Publish the story.', s: 'The same steps become an article.' },
  { id: 'read', name: 'Read', from: 43.2, to: 50, h: '', s: 'Each sentence stands beside its chart. Press a word, and the chart answers.' },
  { id: 'share', name: 'Share', from: T.share, to: 57.6, h: '', s: 'It turns up in feeds, inboxes, chats and the news, all over the world. It is still the same chart, so anyone can press it and check.' },
  { id: 'rest', name: 'The end', from: T.rest, to: Infinity, h: '', s: '' },
] as const;

/** The sky of each act, from the time it starts to turn. Dark skies take light words. */
export const SKIES: readonly (readonly [from: number, to: number, colour: string, dark: boolean])[] = [
  [0, 0, '#f6f1e7', false],
  [7.1, 8.3, '#5b3cc0', true],
  [18.9, 19.3, '#ffc700', false],
  [24.75, 24.95, '#5b3cc0', true],
  [25.1, 25.8, '#2a1d5c', true],
  [36.88, 36.9, '#ddd3fb', false],
  [55.2, 56.2, '#7657ea', true],
  [56.2, 57.6, '#1d1446', true],
];

/** What the two say to each other, in bubbles. The chart shows how; the words say what is going on. */
export const SAYS: readonly { readonly who: 'person' | 'agent' | 'both'; readonly from: number; readonly to: number; readonly words: string; readonly side?: true }[] = [
  { who: 'person', from: 1, to: 3, words: 'I need help!' },
  { who: 'agent', from: 3.45, to: 5, words: 'I’ll help you.', side: true },
  { who: 'both', from: 5.2, to: 7.1, words: 'Let’s investigate!' },
  { who: 'person', from: 9, to: 11.3, words: 'Which airline is\nlate less often?' },
  { who: 'agent', from: 11.7, to: 13.7, words: 'The total says America West.' },
  { who: 'agent', from: 14.5, to: 17, words: 'Let me check each airport.' },
  { who: 'person', from: 17.3, to: 18.9, words: 'It’s Alaska, every time!' },
  { who: 'both', from: T.wow, to: 21.2, words: 'Wow! We found it!' },
  { who: 'person', from: 21.6, to: 24.2, words: 'Let’s share it!' },
  { who: 'person', from: 28.2, to: 30, words: 'The total said\none thing.', side: true },
  { who: 'person', from: 32.4, to: 34.5, words: 'Every airport\nsaid another!', side: true },
  { who: 'both', from: 34.9, to: 36.1, words: 'Now, to the world!' },
  { who: 'both', from: 53.2, to: 55.1, words: 'Look, it’s everywhere!' },
];
