/**
 * The window codec and its one projection (`./viewWindow.ts`).
 *
 * | case                                         | answer                                   |
 * |----------------------------------------------|------------------------------------------|
 * | any window written by `encodeWindow`         | `parseWindow` gives it back (generated)  |
 * | the same window, keys in another order       | the same bytes                           |
 * | a string the codec did not write             | `undefined`, never a guessed range       |
 * | stored, channel shows the column it was set on | served                                 |
 * | stored, channel now shows another column     | not served; the note says why            |
 * | stored but unreadable                        | no window; the note says so              |
 */
import { describe, expect, it } from 'vitest';
import { boundsKind, encodeWindow, mergeWindow, parseWindow, windowLayoutId, windowOfView, windowScope, type StoredChannel, type StoredWindow } from './viewWindow.js';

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
    ['lo not below hi', '{"x":{"field":"a","lo":1,"hi":1}}'],
    ['mixed bound kinds', '{"x":{"field":"a","lo":0,"hi":"2020-01-01"}}'],
    ['unreadable dates', '{"x":{"field":"a","lo":"soon","hi":"later"}}'],
  ])('refuses %s', (_name, text) => {
    expect(parseWindow(text)).toBeUndefined();
  });
});

describe('boundsKind', () => {
  it.each([
    [[0, 1], 'number'],
    [['2020-01-01', '2021-01-01'], 'date'],
    [[1, 0], undefined],
    [[0, Infinity], undefined],
    [[NaN, 1], undefined],
    [['2021-01-01', '2020-01-01'], undefined],
    [[0, 1, 2], undefined],
    ['0,1', undefined],
  ])('%j is %s', (bounds, kind) => {
    expect(boundsKind(bounds)).toBe(kind);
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

describe('windowOfView — the one projection', () => {
  const bindings = { x: 'price', y: 'rating' };
  it('serves nothing when nothing is stored', () => {
    expect(windowOfView(undefined, bindings)).toEqual({});
  });
  it('serves a channel while it shows the column the window was set on', () => {
    const stored = encodeWindow({ x: { field: 'price', lo: 60, hi: 80 } });
    expect(windowOfView(stored, bindings)).toEqual({ window: { x: [60, 80] } });
  });
  it('serves an empty stored window as none', () => {
    expect(windowOfView('{}', bindings)).toEqual({});
  });
  it('does not lay a range of one column over another, and says so', () => {
    const stored = encodeWindow({ x: { field: 'price', lo: 60, hi: 80 }, y: { field: 'rating', lo: 2, hi: 3 } });
    expect(windowOfView(stored, { x: 'weight', y: 'rating' })).toEqual({
      window: { y: [2, 3] },
      windowNote: 'the x window was set on "price"; x shows "weight" now, so it is not applied',
    });
    expect(windowOfView(stored, {})).toEqual({
      windowNote: 'the x window was set on "price"; x shows no column now, so it is not applied; the y window was set on "rating"; y shows no column now, so it is not applied',
    });
  });
  it('serves an unreadable stored value as no window plus a note', () => {
    expect(windowOfView('zoomed', bindings)).toEqual({ windowNote: 'a window is recorded for this view that this version cannot read, so the view shows its whole range' });
  });
});
