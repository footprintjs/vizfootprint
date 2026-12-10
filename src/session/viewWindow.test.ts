/**
 * The window codec (`./viewWindow.ts`); its projection onto a view is the
 * judge's, tested in `./windowAsk.test.ts`.
 *
 * | case                                         | answer                                   |
 * |----------------------------------------------|------------------------------------------|
 * | any window written by `encodeWindow`         | `parseWindow` gives it back (generated)  |
 * | the same window, keys in another order       | the same bytes                           |
 * | a string the codec did not write             | `undefined`, never a guessed range       |
 * | a channel of the right shape the judge refuses | read back: judged alone, never costing the other channel |
 * | bounds of a right shape                      | `boundsIssue`: the door's words, a date end in the range's |
 */
import { describe, expect, it } from 'vitest';
import { boundsIssue, boundsShape, encodeWindow, mergeWindow, parseWindow, windowLayoutId, windowScope, type StoredChannel, type StoredWindow } from './viewWindow.js';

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

function randomChannel(next: () => number): StoredChannel {
  const field = ['price', 'rating', 'when', 'a"b', 'ü'][Math.floor(next() * 5)]!;
  if (next() < 0.5) {
    const lo = (next() - 0.5) * 1e6;
    return { field, lo, hi: lo + 1e-3 + next() * 1e5 };
  }
  const lo = Date.UTC(1990, 0, 1) + Math.floor(next() * 1e12);
  return { field, lo: new Date(lo).toISOString(), hi: new Date(lo + 1 + Math.floor(next() * 1e10)).toISOString() };
}

describe('the scope a window lands under', () => {
  it('is the view’s own layout scope', () => {
    expect(windowScope('scatter')).toBe('window:scatter');
    expect(windowLayoutId('scatter')).toBe('layout:window:scatter');
  });
});

describe('encodeWindow / parseWindow', () => {
  it('round-trips any window (generated, 300 seeds)', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const next = rng(seed);
      const window: { x?: StoredChannel; y?: StoredChannel } = {};
      if (next() < 0.7) window.x = randomChannel(next);
      if (next() < 0.7) window.y = randomChannel(next);
      const text = encodeWindow(window);
      expect(parseWindow(text), `seed ${seed}`).toEqual(window);
      expect(encodeWindow(parseWindow(text)!), `seed ${seed}`).toBe(text);
    }
  });

  it('writes one fixed order, so one window is one string', () => {
    const a: StoredWindow = { y: { hi: 2, lo: 1, field: 'b' } as StoredChannel, x: { field: 'a', lo: 0, hi: 1 } };
    expect(encodeWindow(a)).toBe('{"x":{"field":"a","lo":0,"hi":1},"y":{"field":"b","lo":1,"hi":2}}');
    expect(encodeWindow({})).toBe('{}');
  });

  it.each([
    ['not JSON', 'zoomed in'],
    ['JSON but not an object', '[1,2]'],
    ['null', 'null'],
    ['a channel that is not a position', '{"color":{"field":"a","lo":0,"hi":1}}'],
    ['an entry that is not an object', '{"x":[0,1]}'],
    ['an entry with an extra key', '{"x":{"field":"a","lo":0,"hi":1,"z":2}}'],
    ['an empty field', '{"x":{"field":"","lo":0,"hi":1}}'],
    ['mixed bound kinds', '{"x":{"field":"a","lo":0,"hi":"2020-01-01"}}'],
    ['a date end that is not a string', '{"x":{"field":"a","lo":"2020-01-01","hi":true}}'],
  ])('refuses %s', (_name, text) => {
    expect(parseWindow(text)).toBeUndefined();
  });

  // CHANGED ON PURPOSE (one bad channel never costs the other): these were refused whole, which dropped a valid y
  // window beside them; the codec now reads shape only, and the judge refuses the bad channel alone
  it.each([
    ['lo not below hi', '{"x":{"field":"a","lo":1,"hi":1},"y":{"field":"b","lo":1,"hi":5}}'],
    ['an end no range reads', '{"x":{"field":"a","lo":"2020-01-01","hi":"2020-02-30"},"y":{"field":"b","lo":1,"hi":5}}'],
    ['unreadable dates', '{"x":{"field":"a","lo":"soon","hi":"later"},"y":{"field":"b","lo":1,"hi":5}}'],
  ])('reads %s back for the judge, keeping the other channel', (_name, text) => {
    expect(parseWindow(text)?.y).toEqual({ field: 'b', lo: 1, hi: 5 });
    expect(parseWindow(text)?.x).toBeDefined();
  });
});

describe('boundsShape', () => {
  it.each([
    [[0, 1], 'number'],
    [[1, 0], 'number'],
    [['2020-01-01', '2021-01-01'], 'date'],
    [['soon', 'later'], 'date'],
    [[0, Infinity], undefined],
    [[NaN, 1], undefined],
    [[0, '2020-01-01'], undefined],
    [[0, 1, 2], undefined],
    ['0,1', undefined],
  ])('%j is %s', (bounds, kind) => {
    expect(boundsShape(bounds)).toBe(kind);
  });
});

describe('boundsIssue', () => {
  const EXAMPLE = 'write it in ISO 8601, for example "2020-01-05" or "2020-01-05T10:30:00Z"';
  it.each<[string, number | string, number | string, string | null]>([
    ['two numbers in order', 0, 1, null],
    ['two numbers out of order', 1, 0, 'the x window needs its low end first: [1, 0] is not lo < hi'],
    ['equal numbers', 1, 1, 'the x window needs its low end first: [1, 1] is not lo < hi'],
    ['two dates in order', '2020-01-01', '2021-01-01', null],
    ['two dates out of order', '2021-01-01', '2020-01-01', 'the x window needs its earlier date first: ["2021-01-01", "2020-01-01"] is not lo < hi'],
    ['a low end no range reads', 'Jan 5 2020', '2021-01-01', `the low end of the x window is "Jan 5 2020", which is not a date this library reads — ${EXAMPLE}`],
    ['a high end no range reads', '2020-01-01', '2020-02-30', `the high end of the x window is "2020-02-30", which is not a date this library reads — ${EXAMPLE}`],
    // the range rule's exact order: these two share one millisecond, and a range takes them in this order
    ['two ends below one millisecond apart', '2020-01-01T00:00:00.0001Z', '2020-01-01T00:00:00.0009Z', null],
    ['the same two, swapped', '2020-01-01T00:00:00.0009Z', '2020-01-01T00:00:00.0001Z', 'the x window needs its earlier date first: ["2020-01-01T00:00:00.0009Z", "2020-01-01T00:00:00.0001Z"] is not lo < hi'],
  ])('%s', (_name, lo, hi, words) => {
    expect(boundsIssue('x', lo, hi)).toBe(words);
  });
});

describe('mergeWindow', () => {
  const x: StoredChannel = { field: 'price', lo: 1, hi: 2 };
  const y: StoredChannel = { field: 'rating', lo: 3, hi: 4 };
  it('replaces the channels the act names, keeps the others, and drops a null one', () => {
    expect(mergeWindow({ x }, { y })).toEqual({ x, y });
    expect(mergeWindow({ x, y }, { x: null })).toEqual({ y });
    expect(mergeWindow({ x }, { x: { ...x, lo: 0 } })).toEqual({ x: { ...x, lo: 0 } });
    expect(mergeWindow({}, { x: null })).toEqual({});
  });
});

// the projection of a stored window onto a view is the judge's: `./windowAsk.test.ts` · windowOfView
