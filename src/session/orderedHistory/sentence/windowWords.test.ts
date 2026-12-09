/**
 * A window act in words (`./windowWords.ts`), through the one owner of commit
 * words (`commitWords`) and of act sentences (`actSentence`).
 */
import { describe, expect, it } from 'vitest';
import { quoted } from '../../../prose/quoted.js';
import { userCause, windowSession } from '../../viewWindow.fixture.js';
import { actSentence } from './actSentence.js';
import { commitWords } from './commitWords.js';
import { windowBoundWords, windowShownWords, windowViewOf, windowWords } from './windowWords.js';

/** mulberry32: a small seeded generator. */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Two finite numbers, low first, over every scale — wide, narrow, across zero, and the next double up. */
function randomBounds(next: () => number): readonly [number, number] {
  const magnitude = 10 ** Math.floor(next() * 600 - 300);
  const lo = (next() - 0.5) * 2 * magnitude * (next() < 0.1 ? 0 : 1);
  const shape = next();
  let hi: number;
  if (shape < 0.25) hi = lo + Math.abs(lo) * Number.EPSILON * (1 + Math.floor(next() * 4)) || Number.MIN_VALUE; // a few ulps apart
  else if (shape < 0.5) hi = lo + magnitude * 10 ** -Math.floor(next() * 12); // narrow
  else if (shape < 0.75) hi = -lo + magnitude * next() + Number.MIN_VALUE; // across zero
  else hi = lo + magnitude * (1 + next() * 1e6); // wide
  if (!Number.isFinite(hi)) hi = Number.MAX_VALUE;
  return hi > lo ? [lo, hi] : [lo, lo + Math.max(Math.abs(lo) * Number.EPSILON, Number.MIN_VALUE)];
}

const commit = (value: unknown, viewId = 'layout:window:scatter', field = 'window') => ({ viewId, kind: 'point' as const, field, value });

describe('windowWords', () => {
  it.each([
    ['one channel', '{"x":{"field":"price","lo":60,"hi":80}}', 'asked scatter to show x (price) from 60 to 80; nothing is filtered'],
    ['two channels', '{"x":{"field":"price","lo":60,"hi":80},"y":{"field":"rating","lo":2.5,"hi":3}}', 'asked scatter to show x (price) from 60 to 80 and y (rating) from 2.5 to 3; nothing is filtered'],
    ['a narrow window keeps its digits', '{"x":{"field":"price","lo":60.00012,"hi":60.00019}}', 'asked scatter to show x (price) from 60.00012 to 60.00019; nothing is filtered'],
    ['dates', '{"x":{"field":"day","lo":"2020-01-05","hi":"2020-01-15"}}', 'asked scatter to show x (day) from 2020-01-05 to 2020-01-15; nothing is filtered'],
    ['the whole range', '{}', 'asked scatter to show its whole range again; nothing is filtered'],
    ['a value it cannot read', 'zoomed', 'a window on scatter (a value these words cannot say)'],
    ['a value that is not text', 42, 'a window on scatter (a value these words cannot say)'],
  ])('%s', (_name, value, words) => {
    expect(windowWords(commit(value))).toBe(words);
    expect(commitWords(commit(value))).toBe(words);
  });

  it('names the view by its label when the caller gives labels, and by its id otherwise', () => {
    const c = commit('{"x":{"field":"price","lo":60,"hi":80}}');
    expect(windowWords(c, undefined, { scatter: 'Price and rating' })).toBe('asked Price and rating to show x (price) from 60 to 80; nothing is filtered');
    expect(windowWords(c, undefined, { other: 'Other' })).toContain('asked scatter to show');
    expect(windowWords(c, undefined, null as never)).toContain('asked scatter to show');
  });

  it('in the commit log, a labelled view is named as a labelled chart is, and only once', () => {
    const c = commit('{"x":{"field":"price","lo":60,"hi":80}}');
    expect(commitWords(c, undefined, { labels: { scatter: 'Price and rating' } })).toBe('asked "Price and rating" to show x (price) from 60 to 80; nothing is filtered');
    expect(commitWords(c, undefined, { labels: { other: 'Other' } })).toBe('asked scatter to show x (price) from 60 to 80; nothing is filtered');
  });

  it('prints outside text through the caller’s strategy', () => {
    const c = commit('{"x":{"field":"pr\\"ice","lo":"2020-01-01","hi":"2020-02-01"}}', 'layout:window:sc"at');
    expect(windowWords(c, quoted)).toBe(`asked ${quoted('sc"at')} to show x (${quoted('pr"ice')}) from ${quoted('2020-01-01')} to ${quoted('2020-02-01')}; nothing is filtered`);
    expect(windowWords(c, 'not a function' as never)).toContain('asked sc"at to show');
  });

  it('is not a window commit unless the id and the prop are a window’s', () => {
    expect(windowWords(commit('{}', 'layout:dashboard', 'window'))).toBeUndefined();
    expect(windowWords(commit('{}', 'layout:window:scatter', 'preset'))).toBeUndefined();
    expect(windowWords(commit('{}', 'layout:window:', 'window'))).toBeUndefined();
    expect(windowWords(null as never)).toBeUndefined();
    expect(windowViewOf(7, 'window')).toBeUndefined();
    expect(commitWords(commit('grid', 'layout:dashboard', 'preset'))).toBe('preset = grid');
  });

  it('a recorded window act reads the same in the history sentence', async () => {
    const s = windowSession();
    const res = await s.dispatch({ verb: 'navigate', viewId: 'trend', window: { x: ['2020-01-05', '2020-01-15'] }, cause: userCause() });
    const c = res.ok ? res.commit! : undefined;
    expect(commitWords(c!)).toBe('asked trend to show x (day) from 2020-01-05 to 2020-01-15; nothing is filtered');
    expect(actSentence({ kind: 'navigate', by: 'user', viewId: c!.viewId, field: c!.field, value: c!.value }))
      .toBe('user: asked trend to show x (day) from 2020-01-05 to 2020-01-15; nothing is filtered');
  });
});

/** The number a bound's words name, `about` or not. */
const numberOf = (words: string): number => Number(words.replace(/^about /, ''));

describe('windowBoundWords — two bounds are never one number (d3-format precisionRound)', () => {
  it('says any two different finite bounds as two different words, low first (generated, 3000 seeds)', () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const [lo, hi] = randomBounds(rng(seed));
      const [fromWords, toWords] = windowBoundWords(lo, hi);
      const from = numberOf(fromWords);
      const to = numberOf(toWords);
      expect(from, `seed ${seed}: ${lo} – ${hi}`).not.toBe(to);
      expect(from, `seed ${seed}: ${lo} – ${hi}`).toBeLessThan(to);
      // a bound is bare exactly when its words read back to it, and said with `about` otherwise
      expect(fromWords.startsWith('about '), `seed ${seed}: ${lo} -> ${fromWords}`).toBe(from !== lo);
      expect(toWords.startsWith('about '), `seed ${seed}: ${hi} -> ${toWords}`).toBe(to !== hi);
      // and each word is its bound, off by at most half the step (never a whole part rounded away)
      const half = (hi - lo) / 2;
      if (Number.isFinite(half)) {
        expect(Math.abs(from - lo), `seed ${seed}: ${lo} -> ${fromWords}`).toBeLessThanOrEqual(half);
        expect(Math.abs(to - hi), `seed ${seed}: ${hi} -> ${toWords}`).toBeLessThanOrEqual(half);
      }
    }
  });
  it.each([
    [60, 80, '60', '80'],
    [0, 1, '0', '1'],
    [1000.5, 1000.6, '1000.5', '1000.6'],
    [0.1 + 0.2, 0.4, 'about 0.3', '0.4'],
    [-5e-9, 5e-9, '-5e-9', '5e-9'],
    [123456.7, 123456.8, '123456.7', '123456.8'],
    [8, 12, '8', '12'],
    [8.3, 12.7, '8.3', '12.7'],
    [3, 4.5, '3', '4.5'],
    [1 / 3, 2 / 3, 'about 0.333333', 'about 0.666667'],
    [0.123456789, 9.87654321, 'about 0.123457', 'about 9.87654'],
    // a rounded bound is never said as exact: `about` before it, and only before it
    [1.2345678, 100, 'about 1.23457', '100'],
    [99999.95, 100000.05, 'about 99999.9', 'about 100000'],
    [10, 12.3456789, '10', 'about 12.3457'],
    [2.5, 7.25, '2.5', '7.25'],
    [0, 99, '0', '99'],
    [-1.5e308, 1.5e308, '-1.5e+308', '1.5e+308'],
    [-Number.MAX_VALUE, Number.MAX_VALUE, '-1.7976931348623157e+308', '1.7976931348623157e+308'],
  ])('%s – %s reads %s – %s', (lo, hi, from, to) => {
    expect(windowBoundWords(lo, hi)).toEqual([from, to]);
  });
  it('says `about` in the act’s words and the chart’s words alike, from the one owner', () => {
    expect(windowShownWords({ shown: [{ channel: 'x', lo: 1.2345678, hi: 100 }] })).toBe('showing x about 1.23457 – 100; nothing is filtered');
    const value = JSON.stringify({ x: { field: 'price', lo: 1.2345678, hi: 100 } });
    expect(windowWords({ viewId: 'layout:window:scatter', field: 'window', value })).toBe('asked scatter to show x (price) from about 1.23457 to 100; nothing is filtered');
  });
  it('says a bound of another kind as it is (the codec never stores a mixed pair)', () => {
    expect(windowBoundWords(1, '2024-01-01')).toEqual(['1', '2024-01-01']);
    expect(windowBoundWords('2024-01-01', 2)).toEqual(['2024-01-01', '2']);
  });
  it('says a date bound as written, time and all, through the caller’s strategy', () => {
    expect(windowBoundWords('2024-01-01T06:30', '2024-01-01T18:00')).toEqual(['2024-01-01T06:30', '2024-01-01T18:00']);
    expect(windowBoundWords('2024-01-01', '2024-02-01', quoted)).toEqual([quoted('2024-01-01'), quoted('2024-02-01')]);
  });
});

describe('windowShownWords — what a chart says about its window', () => {
  it.each([
    ['nothing', { shown: [] }, ''],
    ['one channel', { shown: [{ channel: 'x', lo: 60, hi: 80 }] }, 'showing x 60 – 80; nothing is filtered'],
    ['two channels', { shown: [{ channel: 'x', lo: 60, hi: 80 }, { channel: 'y', lo: '2024-01-01T06:00', hi: '2024-02-01' }] }, 'showing x 60 – 80 and y 2024-01-01T06:00 – 2024-02-01; nothing is filtered'],
    ['a window with no mark inside', { shown: [{ channel: 'x', lo: 1000, hi: 2000 }], empty: true }, 'showing x 1000 – 2000; nothing is filtered; no mark falls inside this window'],
    ['empty but nothing drawn', { shown: [], empty: true }, ''],
    ['a channel it could not draw', { shown: [], undrawn: ['y'] }, 'a window on y could not be drawn, so the whole range is shown'],
    ['the view’s note', { shown: [{ channel: 'x', lo: 1, hi: 2 }], note: 'the y window was set on "price"; y shows "rating" now, so it is not applied' }, 'showing x 1 – 2; nothing is filtered; the y window was set on "price"; y shows "rating" now, so it is not applied'],
    ['an empty note', { shown: [], note: '' }, ''],
  ] as const)('%s', (_name, at, words) => {
    expect(windowShownWords(at)).toBe(words);
    expect(windowShownWords(at)).not.toContain('zoomed');
  });
});
