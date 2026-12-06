/**
 * The group rules, one at a time: which cells name a group, the order, the
 * limit, the sentences, the ink and dash, a band's sub-slots and a group's
 * step. The charts that draw by them are tested through their real doors in
 * `../../contract/groupedBars.test.tsx` and `../../contract/overlaidHistograms.test.tsx`.
 */
import { describe, expect, it } from 'vitest';
import type { BinGeom } from '../histogramBins.js';
import { bandSlots } from './bandSlots.js';
import { GROUP_DASHES, GROUP_INKS, MAX_GROUPS, dashNote, groupDash, groupFieldOf, groupInk, groupName, groupWords, groupedName, missingGroupNote, readGroups, tooManyGroups } from './groups.js';
import { sharedBins, stepPath } from './steps.js';

describe('which cells name a group', () => {
  it.each([
    ['a string', 'East', 'East'],
    ['a number', 2024, '2024'],
    ['zero', 0, '0'],
    ['a boolean', false, 'false'],
    ['an empty string', '', undefined],
    ['a blank string', '  ', undefined],
    ['null', null, undefined],
    ['undefined', undefined, undefined],
    ['NaN', Number.NaN, undefined],
    ['Infinity', Number.POSITIVE_INFINITY, undefined],
    ['an object', { name: 'East' }, undefined],
  ])('%s', (_case, cell, name) => {
    expect(groupName(cell)).toBe(name);
  });
});

describe('the groups a chart reads', () => {
  it('keeps first-appearance order, counts each name once, and counts the cells that name none', () => {
    expect(readGroups('year', ['2024', null, '2023', '2024', '', 2023])).toEqual({ field: 'year', names: ['2024', '2023'], missing: 2 });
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
  ])('names %j in a chart\'s accessible name', (names, words) => {
    expect(groupedName({ field: 'year', names, missing: 0 })).toBe(words);
  });
});

describe('the limit', () => {
  const read = (count: number) => ({ field: 'year', names: Array.from({ length: count }, (_, i) => String(i)), missing: 0 });

  it('has one hue for every group it draws, and one more group is refused', () => {
    expect(GROUP_INKS).toHaveLength(MAX_GROUPS);
    expect(tooManyGroups(read(MAX_GROUPS), 'bar chart')).toBeUndefined();
    expect(tooManyGroups(read(MAX_GROUPS + 1), 'bar chart')).toBe('9 groups in "year" — a bar chart draws at most 8 groups, one colour each. Bind group to a column with at most 8 values, or narrow the rows to 8 of its values.');
  });
});

describe('the sentences', () => {
  it.each([
    [0, undefined],
    [1, '1 bar has no value in "year" and is not drawn.'],
    [3, '3 bars have no value in "year" and are not drawn.'],
  ])('%i rows with no group', (missing, sentence) => {
    expect(missingGroupNote({ field: 'year', names: ['a'], missing }, ['bar', 'bars'])).toBe(sentence);
  });

  it.each([
    [['a', 'b', 'c', 'd'], undefined],
    [['a', 'b', 'c', 'd', 'e'], 'e is drawn with a solid outline like a — only 4 dashes stay distinct; colour and the key tell them apart.'],
    [['a', 'b', 'c', 'd', 'e', 'f'], 'e and f are drawn with a solid outline like a — only 4 dashes stay distinct; colour and the key tell them apart.'],
  ])('groups %j past the last dash', (names, sentence) => {
    expect(dashNote({ field: 'year', names, missing: 0 })).toBe(sentence);
  });
});

describe('ink and dash', () => {
  const read = { field: 'year', names: ['a', 'b', 'c', 'd', 'e'], missing: 0 };

  it('a group wears the hue of its place, or the host\'s colour', () => {
    expect(read.names.map((name) => groupInk(read, name))).toEqual(GROUP_INKS.slice(0, 5));
    expect(groupInk(read, 'b', (name) => `ink-${name}`)).toBe('ink-b');
  });

  it('a group takes the dash of its place, solid past the last', () => {
    expect(read.names.map((name) => groupDash(read, name))).toEqual([...GROUP_DASHES, '']);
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
