/**
 * The group rules, one at a time: what a group is (its value with its type),
 * the order, the limit, the sentences, the ink and dash, one mark per place,
 * shared bin edges, a band's sub-slots and a group's step. The charts that
 * draw by them are tested through their real doors in
 * `../../contract/groupedBars.test.tsx` and `../../contract/overlaidHistograms.test.tsx`.
 */
import { describe, expect, it } from 'vitest';
import type { BinGeom } from '../histogramBins.js';
import { bandSlots } from './bandSlots.js';
import { GROUP_DASHES, GROUP_INKS, MAX_GROUPS, dashNote, firstOfEach, groupDash, groupFieldOf, groupInk, groupOf, groupOrder, groupRefusal, groupWords, groupedName, readGroups, repeatNote, unplacedNotes } from './groups.js';
import { binOverlap, groupedBars, overlaidBins } from './plan.js';
import { sharedBins, stepPath } from './steps.js';
import { groupColor } from '../index.js';
import { slateLight } from '../../theme/presets.js';

/** The groups of these cells, as a chart reads them. */
const read = (cells: readonly unknown[], given?: readonly string[]) => readGroups('year', cells, given);

describe('what a group is: its value, with its type', () => {
  const JAN = new Date('2024-01-01T00:00:00.000Z');
  it.each([
    ['a string', 'East', 'East'],
    ['a number', 2024, '2024'],
    ['zero', 0, '0'],
    ['minus zero, the same value as zero (SameValueZero)', -0, '0'],
    ['a boolean', false, 'false'],
    ['a bigint', 12n, '12'],
    ['a date, named as the library writes one', JAN, '2024-01-01T00:00:00.000Z'],
    ['another date object at the same instant', new Date(JAN.getTime()), '2024-01-01T00:00:00.000Z'],
  ])('%s is a group', (_case, cell, name) => {
    expect(groupOf(read([cell, 'other']), cell)).toBe(name);
  });

  it.each([
    ['null: no value', [null], ['1 bar has no value in "year" and is not drawn.']],
    ['undefined: no value', [undefined, undefined], ['2 bars have no value in "year" and are not drawn.']],
    ['an empty string: empty text, a value but none a key can show', [''], ['1 bar has empty text in "year" and is not drawn.']],
    ['a blank string: empty text', ['  ', '\t'], ['2 bars have empty text in "year" and are not drawn.']],
    ['NaN, named as it is', [Number.NaN], ['1 bar has a value in "year" that no group can stand for (NaN) and is not drawn.']],
    ['the infinities and an invalid date, each named once', [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, new Date('nope'), Number.POSITIVE_INFINITY], ['4 bars have a value in "year" that no group can stand for (Infinity, -Infinity and Invalid Date) and are not drawn.']],
    ['each kind in its own words', [null, '', Number.NaN], ['1 bar has no value in "year" and is not drawn.', '1 bar has empty text in "year" and is not drawn.', '1 bar has a value in "year" that no group can stand for (NaN) and is not drawn.']],
  ])('%s: never a group, and said in true words', (_case, cells, notes) => {
    const groups = read(['East', ...cells]);
    for (const cell of cells) expect(groupOf(groups, cell)).toBeUndefined();
    expect(groups.names).toEqual(['East']);
    expect(unplacedNotes(groups, ['bar', 'bars'])).toEqual(notes);
    expect(groupRefusal(groups, 'bar chart')).toBeUndefined();
  });

  it.each([
    ['an object', { name: 'East' }, '"year" holds {"name":"East"}, which is not a category — a group value must be text, a number, a boolean or a date.'],
    ['an array', ['a', 'b'], '"year" holds ["a","b"], which is not a category — a group value must be text, a number, a boolean or a date.'],
    ['a long object, cut short', { text: 'x'.repeat(60) }, `"year" holds {"text":"${'x'.repeat(31)}…, which is not a category — a group value must be text, a number, a boolean or a date.`],
  ])('refuses %s: it is not a category, and never said to be missing', (_case, cell, sentence) => {
    const groups = read(['East', cell, { other: 1 }]);
    expect(groupOf(groups, cell)).toBeUndefined();
    expect(unplacedNotes(groups, ['bar', 'bars'])).toEqual([]);
    expect(groupRefusal(groups, 'bar chart')).toBe(sentence);
  });

  it('holds 0 and -0, and two dates at one instant, as one group each', () => {
    expect(read([0, -0, JAN, new Date(JAN.getTime())]).names).toEqual(['0', '2024-01-01T00:00:00.000Z']);
  });

  it.each([
    ['a number and a string', [1, '1'], '"year" holds 1 (a number) and "1" (text), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.'],
    ['a boolean and a string', [true, 'true'], '"year" holds true (true or false) and "true" (text), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.'],
    ['a bigint and a number', [1n, 1], '"year" holds 1 (a big integer) and 1 (a number), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.'],
    ['a string and a date', ['2024-01-01T00:00:00.000Z', JAN], '"year" holds "2024-01-01T00:00:00.000Z" (text) and 2024-01-01T00:00:00.000Z (a date), which print alike — a bar chart names each group by how it prints, so the two would read as one. Give the column one type.'],
  ])('refuses %s that print alike, never merging them', (_case, cells, sentence) => {
    const groups = read(cells);
    expect(groupOf(groups, cells[0])).toBe(groupOf(groups, cells[1]));
    expect(groupRefusal(groups, 'bar chart')).toBe(sentence);
  });

  it('a cell of a group the read does not hold is in no group', () => {
    expect(groupOf(read(['2023']), '2024')).toBeUndefined();
  });
});

describe('the order groups are drawn in', () => {
  it.each([
    ['numbers ascending, as numbers', [2024, 10, 9, 2023], ['9', '10', '2023', '2024']],
    ['text by code unit', ['b', 'B', 'a'], ['B', 'a', 'b']],
    ['dates ascending', [new Date(2), new Date(1)], [new Date(1).toISOString(), new Date(2).toISOString()]],
    ['booleans, false first', [true, false], ['false', 'true']],
  ])('sorted with no order given: %s', (_case, cells, names) => {
    expect(read(cells).names).toEqual(names);
  });

  it('never the order rows arrive in: reversed rows give one order', () => {
    const rows = ['2024', '2023', '2025', '2023'];
    expect(read(rows).names).toEqual(read([...rows].reverse()).names);
  });

  it('a given order first, as given, then the groups it does not name, sorted', () => {
    expect(groupOrder(['North', 'East'], ['West', 'East', 'Centre'])).toEqual(['North', 'East', 'Centre', 'West']);
  });

  it('skips a blank or repeated name in a given order', () => {
    expect(groupOrder(['', 'a', ' ', 'a'], ['b'])).toEqual(['a', 'b']);
  });

  it.each([
    ['a group the given order names is not listed again', ['2024'], ['2023', '2024'], ['2024', '2023']],
    ['two values that print alike across cells are one name', undefined, [1, '1', 2], ['1', '2']],
    ['a given name and an alike value of another type are one name', ['1'], ['1', 1], ['1']],
  ])('lists each name once: %s', (_case, given, cells, names) => {
    expect(groupOrder(given, cells)).toEqual(names);
  });

  it('keeps a given group with no rows in its place, and says it has none', () => {
    const groups = read(['2024'], ['2023', '2024']);
    expect(groups.names).toEqual(['2023', '2024']);
    expect(groups.absent).toEqual(['2023']);
    expect(groupedName(groups)).toBe(', grouped by year: 2023 and 2024 (no rows for 2023)');
  });

  it('finds the field on the group channel, or none', () => {
    expect(groupFieldOf({ category: 'region', group: 'year' })).toBe('year');
    expect(groupFieldOf({ category: 'region' })).toBeUndefined();
  });

  it.each([
    [[], ''],
    [['a'], 'a'],
    [['a', 'b'], 'a and b'],
    [['a', 'b', 'c'], 'a, b and c'],
  ])('lists %j as %j', (names, words) => {
    expect(groupWords(names)).toBe(words);
  });

  it.each([
    [['2023', '2024'], ', grouped by year: 2023 and 2024'],
    [[], ', grouped by year: no group drawn'],
  ])('names %j in a chart\'s accessible name', (cells, words) => {
    expect(groupedName(read(cells))).toBe(words);
  });
});

describe('the limit', () => {
  const many = (count: number) => read(Array.from({ length: count }, (_, i) => String(i)));

  it('has one hue for every group it draws, and one more group is refused', () => {
    expect(GROUP_INKS).toHaveLength(MAX_GROUPS);
    expect(groupRefusal(many(MAX_GROUPS), 'bar chart')).toBeUndefined();
    expect(groupRefusal(many(MAX_GROUPS + 1), 'bar chart')).toBe('9 groups in "year" — a bar chart draws at most 8 groups, one colour each. Bind group to a column with at most 8 values, or show at most 8 of its values: narrowing the rows does that only when the group channel is not folded or is folded over the rows (basis \'rows\'), since a fold over the table counts every value it holds.');
  });

  it('counts a given group with no rows: it keeps a hue', () => {
    expect(groupRefusal(read(['0'], Array.from({ length: MAX_GROUPS + 1 }, (_, i) => String(i))), 'bar chart')).toMatch(/^9 groups/);
  });
});

describe('the sentences', () => {
  it('says nothing when every row names a group', () => {
    expect(unplacedNotes(read(['a', 'b']), ['bar', 'bars'])).toEqual([]);
  });

  it.each([
    [['a', 'b', 'c', 'd'], undefined],
    [['a', 'b', 'c', 'd', 'e'], 'e is drawn with a solid outline like a — only 4 dashes stay distinct; colour and the key tell them apart.'],
    [['a', 'b', 'c', 'd', 'e', 'f'], 'e and f are drawn with a solid outline like a — only 4 dashes stay distinct; colour and the key tell them apart.'],
  ])('groups %j past the last dash', (cells, sentence) => {
    expect(dashNote(read(cells))).toBe(sentence);
  });
});

describe('ink and dash', () => {
  const groups = read(['a', 'b', 'c', 'd', 'e']);

  it('resolves a named group in the supplied order with a light fallback and never cycles', () => {
    const names = ['H', 'A', 'G', 'B', 'F', 'C', 'E', 'D'];
    expect(groupColor(names, 'B')).toBe('var(--vzf-group-yellow)');
    expect(groupColor(names, 'E')).toBe('var(--vzf-group-violet)');
    expect(groupColor(names, 'B', undefined, slateLight.colors)).toBe('var(--vzf-group-yellow, #f2a600)');
    expect(groupColor(names, 'H', name => `var(--host-${name})`)).toBe('var(--host-H)');
    expect(groupColor(names, 'missing', () => 'red')).toBeUndefined();
    expect(groupColor([...names, 'I'], 'I')).toBeUndefined();
  });

  it('a group wears the hue of its place, or the host\'s colour', () => {
    expect(groups.names.map((name) => groupInk(groups, name))).toEqual(GROUP_INKS.slice(0, 5));
    expect(groupInk(groups, 'b', (name) => `ink-${name}`)).toBe('ink-b');
  });

  it('a group takes the dash of its place, solid past the last', () => {
    expect(groups.names.map((name) => groupDash(groups, name))).toEqual([...GROUP_DASHES, '']);
  });

  it('a group keeps its hue when a filter leaves it alone, under a given order', () => {
    const order = ['2023', '2024'];
    const all = read(['2023', '2024'], order);
    const filtered = read(['2024'], order);
    expect(groupInk(filtered, '2024')).toBe(groupInk(all, '2024'));
    expect(groupInk(filtered, '2024')).toBe(GROUP_INKS[1]);
  });
});

describe('one mark per place', () => {
  it('keeps the first item for each place and returns the rest, in order', () => {
    expect(firstOfEach(['a1', 'b1', 'a2', 'a3'], (s) => s[0]!)).toEqual({ kept: ['a1', 'b1'], repeated: ['a2', 'a3'] });
  });

  it.each([
    [[], undefined],
    [['East · 2024: 9'], '1 bar repeats a category and group already drawn and is not drawn (the first is): East · 2024: 9.'],
    [['a', 'b'], '2 bars repeat a category and group already drawn and are not drawn (the first is): a and b.'],
    [['a', 'b', 'c', 'd', 'e', 'f', 'g'], '7 bars repeat a category and group already drawn and are not drawn (the first is): a, b, c, d, e and 2 more.'],
  ])('says %j', (repeated, sentence) => {
    expect(repeatNote(repeated, ['bar', 'bars'], 'category and group')).toBe(sentence);
  });

  it('a grouped bar chart draws the first row for a category and group, and says the rest', () => {
    const plan = groupedBars('year', [{ category: 'East', group: '2024', count: 5 }, { category: 'East', group: '2024', count: 9 }, { category: 'West', group: '2024', count: 2 }], undefined);
    expect(plan.marks.map((d) => d.count)).toEqual([5, 2]);
    expect(plan.notes).toEqual(['1 bar repeats a category and group already drawn and is not drawn (the first is): East · 2024: 9.']);
  });

  it('an overlaid histogram draws the first bin for a group and pair of edges, and says the rest', () => {
    const { plan } = overlaidBins('kind', [{ x0: 0, x1: 10, count: 3, group: 'a' }, { x0: 0, x1: 10, count: 8, group: 'a' }], undefined);
    expect(plan.marks.map((g) => g.count)).toEqual([3]);
    expect(plan.notes).toEqual(['1 bin repeats a group and bin already drawn and is not drawn (the first is): a 0–10: 8.']);
    expect(plan.refused).toBeUndefined();
  });
});

describe('one set of bin edges', () => {
  const bin = (p0: number, p1: number, group: string): BinGeom => ({ x0: p0, x1: p1, p0, p1, count: 1, group });
  const groups = read(['A', 'B', 'C']);

  it.each([
    ['the same edges in every group', [bin(0, 10, 'A'), bin(10, 20, 'A'), bin(0, 10, 'B'), bin(10, 20, 'B')]],
    ['a group missing a bin the others have', [bin(0, 10, 'A'), bin(10, 20, 'A'), bin(10, 20, 'B')]],
    ['groups on disjoint bins', [bin(0, 10, 'A'), bin(20, 30, 'B')]],
    ['no bins', []],
  ])('draws %s', (_case, geoms) => {
    expect(binOverlap(groups, geoms)).toBeUndefined();
  });

  it.each([
    ['bins across groups that overlap', [bin(0, 10, 'A'), bin(10, 20, 'A'), bin(5, 15, 'B')], 'bins of A (0–10) and B (5–15) overlap without sharing their edges, and 1 more bin overlap the same way — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['one bin inside another', [bin(0, 20, 'A'), bin(5, 10, 'B'), bin(5, 10, 'C')], 'bins of A (0–20) and B and C (5–10) overlap without sharing their edges — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['bins starting on one edge and ending on two', [bin(0, 10, 'A'), bin(0, 20, 'B')], 'bins of A (0–10) and B (0–20) overlap without sharing their edges — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['an overlap beside a group named twice on one pair of edges', [bin(0, 10, 'A'), bin(0, 10, 'A'), bin(5, 15, 'B')], 'bins of A (0–10) and B (5–15) overlap without sharing their edges — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['bins of one group that overlap', [bin(0, 10, 'A'), bin(5, 15, 'A')], 'bins of A (0–10) and A (5–15) overlap without sharing their edges — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
    ['several overlaps', [bin(0, 10, 'A'), bin(2, 12, 'B'), bin(4, 14, 'C'), bin(6, 16, 'A')], 'bins of A (0–10) and B (2–12) overlap without sharing their edges, and 2 more bins overlap the same way — overlaid groups are drawn on one set of bin edges. Bin every group on the same edges.'],
  ])('refuses %s, naming the groups and edges', (_case, geoms, sentence) => {
    expect(binOverlap(groups, geoms)).toBe(sentence);
  });

  it('an overlaid histogram whose groups\' edges differ is refused, and one with too many groups says that first', () => {
    const data = [{ x0: 0, x1: 10, count: 3, group: 'A' }, { x0: 5, x1: 15, count: 2, group: 'B' }];
    expect(overlaidBins('kind', data, undefined).plan.refused).toMatch(/^bins of A \(0–10\) and B \(5–15\) overlap/);
    expect(overlaidBins('kind', [...data, { x0: 0, x1: 10, count: 1, group: 1 }, { x0: 0, x1: 10, count: 1, group: '1' }], undefined).plan.refused).toMatch(/print alike/);
  });
});

describe('a band\'s sub-slots', () => {
  it.each([
    ['two groups, both present', ['a', 'b'], ['a', 'b']],
    ['two groups, the first missing', ['a', 'b'], ['b']],
    ['three groups, the middle missing', ['a', 'b', 'c'], ['a', 'c']],
  ])('%s: one place per group, in order, empty where missing', (_case, groups, present) => {
    const slots = bandSlots(100, 100, groups, (group) => (present.includes(group) ? { group } : undefined));
    expect(slots.map((slot) => slot.group)).toEqual(groups);
    expect(slots.map((slot) => slot.datum !== undefined)).toEqual(groups.map((group) => present.includes(group)));
    // the places fill the middle 76% of the band an ordinary bar takes, the same width each, a gap between
    const room = 76 / groups.length;
    slots.forEach((slot, i) => {
      expect(slot.room).toBeCloseTo(room, 9);
      expect(slot.x).toBeCloseTo(112 + i * room + 1, 9);
      expect(slot.width).toBeCloseTo(room - 2, 9);
    });
  });

  it('narrows the gap on a narrow band so a bar keeps three quarters of its place', () => {
    const [slot] = bandSlots(0, 4, ['a', 'b'], () => undefined);
    expect(slot!.width).toBeCloseTo(slot!.room * 0.75, 9);
  });

  it('holds no place when no group is drawn', () => {
    expect(bandSlots(0, 100, [], () => undefined)).toEqual([]);
  });
});

describe('a group\'s step', () => {
  const bin = (p0: number, p1: number, count: number): BinGeom => ({ x0: p0, x1: p1, p0, p1, count });
  const id = (v: number) => v;
  const y = (count: number) => 100 - count;

  it.each([
    ['one bin', [bin(0, 10, 4)], 'M0,100V96H10V100'],
    ['two touching bins, given out of order', [bin(10, 20, 9), bin(0, 10, 4)], 'M0,100V96H10V91H20V100'],
    ['a missing bin between two', [bin(0, 10, 6), bin(20, 30, 11)], 'M0,100V94H10V100M20,100V89H30V100'],
    ['no bin', [], ''],
  ])('%s', (_case, bins, d) => {
    expect(stepPath(bins, id, y, 100)).toBe(d);
  });

  it('every group\'s bins share one column per pair of edges, in edge order', () => {
    expect(sharedBins([bin(10, 20, 1), bin(0, 10, 2), bin(10, 20, 3), bin(0, 5, 4)]).map((g) => [g.p0, g.p1, g.count])).toEqual([[0, 5, 4], [0, 10, 2], [10, 20, 1]]);
  });
});
