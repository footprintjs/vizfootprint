/**
 * WHAT A LEGEND COUNTS, as a table and over generated tables.
 *
 * | case                                   | entries                         | the part                         |
 * |----------------------------------------|---------------------------------|----------------------------------|
 * | no selection                           | each group, first-drawn order   | none: the total alone            |
 * | a selection, every mark judged         | the same                        | `n of m`, `0 of m` kept, not hidden |
 * | a selection, a mark not judged         | the same                        | that group's part not known      |
 * | more groups than the bound             | `limit - 1`, then one entry     | the cut groups counted together  |
 * | exactly the bound                      | every group, no last entry      | —                                |
 * | a bound that is not a whole number ≥ 1 | the default, 30 (Vega's)        | —                                |
 */
import { describe, expect, it } from 'vitest';
import { LEGEND_LIMIT, countGroups, legendLimit, type LegendMark } from './counts.js';

/** A seeded generator (mulberry32), so a failing table is named by its seed. */
function generator(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NAMES = ['East', 'West', 'North', 'South', 'Mid'];

describe('every entry\'s "n of m" is the count by hand (400 generated tables)', () => {
  it('no selection, a selection judged everywhere, and a selection with unjudged marks', () => {
    for (let seed = 1; seed <= 400; seed++) {
      const next = generator(seed);
      const live = next() < 0.7;
      const withUnjudged = next() < 0.3;
      const marks: LegendMark[] = Array.from({ length: Math.floor(next() * 25) }, () => {
        const group = NAMES[Math.floor(next() * NAMES.length)]!;
        const roll = next();
        return withUnjudged && roll < 0.15 ? { group } : { group, kept: roll < 0.55 };
      });
      const limit = 1 + Math.floor(next() * 6);
      const counted = countGroups(marks, live, limit);
      // by hand: the groups in the order their first mark comes, each mark of a group once
      const order: string[] = [];
      for (const m of marks) if (!order.includes(m.group)) order.push(m.group);
      const total = (names: readonly string[]) => marks.filter((m) => names.includes(m.group)).length;
      const kept = (names: readonly string[]) => marks.filter((m) => names.includes(m.group) && m.kept === true).length;
      const judged = (names: readonly string[]) => marks.every((m) => !names.includes(m.group) || m.kept !== undefined);
      const expected = (names: readonly string[]) => {
        const m = total(names);
        if (!live) return { state: 'none' };
        if (!judged(names)) return { state: 'unknown', total: m };
        return { state: 'known', part: kept(names), total: m };
      };
      const named = `seed ${String(seed)}`;
      expect(counted.groups.map((g) => g.group), named).toEqual(order);
      for (const g of counted.groups) {
        expect(g.total, named).toBe(total([g.group]));
        expect(g.share, named).toEqual(expected([g.group]));
      }
      // the bound: past it, the first limit - 1 groups keep their entries and the rest share the last one
      if (order.length <= limit) {
        expect(counted.shown, named).toEqual(counted.groups);
        expect(counted.more, named).toBeUndefined();
      } else {
        expect(counted.shown.map((g) => g.group), named).toEqual(order.slice(0, limit - 1));
        const cut = order.slice(limit - 1);
        expect(counted.more, named).toEqual({ names: cut, total: total(cut), share: expected(cut) });
        // every row is in exactly one entry
        expect(counted.shown.reduce((sum, g) => sum + g.total, 0) + counted.more!.total, named).toBe(marks.length);
      }
    }
  });
});

describe('the cases by hand', () => {
  it('a group with rows and none kept says 0 of m; it is not hidden', () => {
    const counted = countGroups([{ group: 'A', kept: false }, { group: 'A', kept: false }, { group: 'B', kept: true }], true, 30);
    expect(counted.shown).toEqual([
      { group: 'A', total: 2, share: { state: 'known', part: 0, total: 2 } },
      { group: 'B', total: 1, share: { state: 'known', part: 1, total: 1 } },
    ]);
  });

  it('one mark that could not be judged makes its group\'s part not known, never kept', () => {
    expect(countGroups([{ group: 'A', kept: true }, { group: 'A' }], true, 30).shown[0]!.share).toEqual({ state: 'unknown', total: 2 });
  });

  it('a bound of 1 cuts every group into the one entry; exactly the bound cuts none', () => {
    expect(countGroups([{ group: 'A' }, { group: 'B' }], false, 1)).toEqual({ groups: [{ group: 'A', total: 1, share: { state: 'none' } }, { group: 'B', total: 1, share: { state: 'none' } }], shown: [], more: { names: ['A', 'B'], total: 2, share: { state: 'none' } } });
    expect(countGroups([{ group: 'A' }], false, 1).more).toBeUndefined();
    expect(countGroups([{ group: 'A' }, { group: 'B' }], false, 2).more).toBeUndefined();
  });

  it.each([
    [undefined, LEGEND_LIMIT], [5, 5], [1, 1], [0, LEGEND_LIMIT], [-3, LEGEND_LIMIT], [2.5, LEGEND_LIMIT],
    [Number.NaN, LEGEND_LIMIT], [Number.POSITIVE_INFINITY, LEGEND_LIMIT], ['8', LEGEND_LIMIT],
  ])('a bound asked as %s is %s', (asked, limit) => {
    expect(legendLimit(asked)).toBe(limit);
  });

  it('the default bound is Vega\'s symbolLimit', () => {
    expect(LEGEND_LIMIT).toBe(30);
  });
});
