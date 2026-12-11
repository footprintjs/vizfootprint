import { describe, expect, it } from 'vitest';
import { actWords } from 'vizfootprint/session';
import { recordWords } from './recordWords.js';

/** A seeded generator (mulberry32), so every run judges the same cases. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NUMBERS = [0, -0, 1, 2.5, -1.005, 1.004, 3, 1e6, -42.125, 0.1 + 0.2];
const ENDS: readonly unknown[] = [null, ...NUMBERS, ...NUMBERS.map((exclusive) => ({ exclusive }))];
const PLAIN_FIELDS = ['n', 'score', 'my field', 'a_b.c-d', 'window', 'sort', 'x'.repeat(40)];
const OTHER_FIELDS = ['pValue', '__analysis__', 'naïve', 'a"b', 'x'.repeat(41), ''];
const VIEWS = ['plot', 'p 1', 'link:a', 'sort:plot', 'window:plot', 'analysis:t'];
const SCALARS: readonly unknown[] = [...NUMBERS, true, false, '', 'apple', 'a b', 'naïve', 'a"b', null, Number.NaN, Infinity, [1], { exclusive: 1 }, '2026-01-05'];

/** The local rule against the record's (`actWords`): equal wherever the local rule speaks; how many it spoke for. */
function judge(kind: 'select' | 'filter', viewId: string, field: string, value: unknown): boolean {
  const local = recordWords(kind, viewId, field, value);
  if (local === undefined) return false;
  expect(local, JSON.stringify({ kind, viewId, field, value })).toBe(actWords({ kind, viewId, field, value }));
  return true;
}

describe('recordWords: the record\'s words for a plain select or filter, held equal to `actWords`', () => {
  it('over every pair of number ends and every scalar, on every field and view', () => {
    let said = 0;
    let cases = 0;
    for (const viewId of VIEWS) {
      for (const field of [...PLAIN_FIELDS, ...OTHER_FIELDS]) {
        for (const lo of [...ENDS, '2026-01-05', { exclusive: '2026-01-05' }, { exclusive: 1, extra: 2 }]) {
          for (const hi of ENDS) {
            cases++;
            if (judge('filter', viewId, field, [lo, hi])) said++;
          }
        }
        for (const value of [...SCALARS, [1, 2, 3]]) {
          cases++;
          if (judge('select', viewId, field, value)) said++;
          if (judge('filter', viewId, field, value)) said++;
        }
      }
    }
    // not an empty copy: on each plain view (2) and plain field (7), every pair of number ends (21 × 21) and every plain
    // scalar (10 numbers, 2 booleans, '', 'apple', 'a b', and a day as plain text) is said
    expect(said).toBe(2 * 7 * (21 * 21 + 16));
    expect(cases).toBeGreaterThan(said);
  });

  it('over generated numbers and plain text', () => {
    const random = seeded(271);
    const number = () => (random() < 0.3 ? Math.round((random() - 0.5) * 200) : (random() - 0.5) * 10 ** Math.floor(random() * 8));
    const end = () => { const r = random(); return r < 0.2 ? null : r < 0.5 ? { exclusive: number() } : number(); };
    const PLAIN = 'abcXYZ019 _.-';
    const text = () => Array.from({ length: 1 + Math.floor(random() * 12) }, () => PLAIN[Math.floor(random() * PLAIN.length)]).join('');
    let said = 0;
    for (let i = 0; i < 3000; i++) {
      const field = text();
      if (judge('filter', 'plot', field, [end(), end()])) said++;
      if (judge('select', 'plot', field, random() < 0.5 ? number() : text())) said++;
    }
    expect(said).toBe(6000);
  });

  it('says nothing where the record\'s words could differ: a date, a clear, a lane field, a record view, text beyond the plain', () => {
    expect(recordWords('filter', 'plot', 'd', ['2026-01-05', null])).toBeUndefined();
    expect(recordWords('select', 'plot', 'n', null)).toBeUndefined();
    expect(recordWords('select', 'plot', 'pValue', 1)).toBeUndefined();
    expect(recordWords('select', 'link:a', 'n', 1)).toBeUndefined();
    expect(recordWords('select', 'plot', 'n', 'naïve')).toBeUndefined();
    expect(recordWords('filter', 'plot', 'n', [1, 2, 3])).toBeUndefined();
    expect(recordWords('filter', 'plot', 'n', [[1], null])).toBeUndefined();
  });
});
