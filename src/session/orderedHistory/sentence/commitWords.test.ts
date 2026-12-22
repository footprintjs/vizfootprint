import { describe, expect, it } from 'vitest';
import { analysisLaneWords, asGiven, clearsOneColumn, commitValueWords, commitWords, isSelfDescribingKind, rangeEndWords, rangeWords, type CommitWordsInput } from './commitWords.js';
import { clauseMatcher } from '../../../data/predicate.js';
import { readStoredRange } from '../../../data/rangeEnd.js';

const c = (extra: Partial<CommitWordsInput>): CommitWordsInput => ({ viewId: 'bar', kind: 'point', field: 'category', value: 'Formal', ...extra });

describe('the words of one commit (the commit log chip reads these)', () => {
  it.each([
    ['a point', c({}), 'category = Formal'],
    ['a fractional point', c({ value: 1.234 }), 'category = 1.23'],
    ['an interval', c({ viewId: 'scatter', kind: 'interval', field: 'price', value: [100, 150] }), 'price = 100 – 150'],
    ['a half-open interval', c({ kind: 'interval', field: 'price', value: [null, 150] }), 'price = up to 150'],
    ['an interval open above', c({ kind: 'interval', field: 'day', value: ['2026-01-01', null] }), 'day = at least 2026-01-01'],
    ['a match', c({ kind: 'match', value: { values: ['A', 'B'] } }), 'category in {A, B}'],
    ['an exclusion', c({ kind: 'match', value: { values: [], exclude: true } }), 'category not in {}'],
    ['a cell', c({ viewId: 'heatmap', kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: [[100, 150], 'Formal'] }), 'price 100 – 150 and category = Formal'],
    ['a cell with a blank side', c({ kind: 'cell', fields: ['price', 'note'], value: [[0, 10], null] }), 'price 0 – 10 and note = ∅'],
    ['a cleared cell', c({ kind: 'cell', fields: ['price', 'category'], value: null }), '(cleared)'],
    ['an ego walk', c({ kind: 'neighbourhood', fields: ['s', 't'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b'] } }), 'a and its 1 neighbour (ego, 1 hop)'],
    ['a path with no path', c({ kind: 'neighbourhood', fields: ['s', 't'], value: { seed: 'a', derivation: 'path', hops: null, to: 'z', ids: ['a', 'z'] } }), 'a and 1 more node (path, no path)'],
    ['a component', c({ kind: 'neighbourhood', fields: ['s', 't'], value: { seed: 'a', derivation: 'component', hops: 2, ids: ['a', 'b', 'c'] } }), 'a and 2 more nodes (component, 2 hops)'],
    ['a cleared walk', c({ kind: 'neighbourhood', fields: ['s', 't'], value: null }), '(cleared)'],
    ['an edited link', c({ viewId: 'link:bar:point→scatter', field: 'response', value: { source: 'bar', kind: 'point', target: 'scatter', response: 'filter' } }), 'bar point → scatter: filter'],
    ['an un-declared link', c({ viewId: 'link:bar:point→scatter', field: 'response', value: null }), '∅'],
    ['an analysis', c({ viewId: 'analysis:rate', field: '__analysis__', value: { id: 'rate' } }), 'analysis rate'],
    ['a test from a foreign log', c({ viewId: 'other', field: 'pValue', value: { p: 0.1 } }), 'test'],
    ['words back to the declaration', c({ viewId: 'prose:scatter', field: 'title', value: null }), 'title = ∅'],
  ])('%s', (_, input, words) => {
    expect(commitWords(input)).toBe(words);
  });

  // THE RANGE WORDS TABLE, every row, numbers and dates — the one owner a chip, a sentence and a chart's range in force say.
  // CHANGED ON PURPOSE (a date-only end says its moment): five date twins said a bare day on a kept high end or on a
  // low end left out, where the day is ONE moment, 00:00 UTC, and reads as the whole day. Those two ends say the
  // moment now. The number words and the other three date twins are the bytes they were.
  it.each([
    [[20, 30], '20 – 30', ['2026-01-01', '2026-02-01'], '2026-01-01 – 2026-02-01 00:00 UTC'],
    [[20, { exclusive: 30 }], 'at least 20, less than 30', ['2026-01-01', { exclusive: '2026-02-01' }], 'from 2026-01-01, before 2026-02-01'],
    [[{ exclusive: 20 }, 30], 'more than 20, up to 30', [{ exclusive: '2026-01-01' }, '2026-02-01'], 'after 2026-01-01 00:00 UTC, up to 2026-02-01 00:00 UTC'],
    [[{ exclusive: 20 }, { exclusive: 30 }], 'more than 20, less than 30', [{ exclusive: '2026-01-01' }, { exclusive: '2026-02-01' }], 'after 2026-01-01 00:00 UTC, before 2026-02-01'],
    [[150, null], 'at least 150', ['2026-01-01', null], 'at least 2026-01-01'],
    [[{ exclusive: 150 }, null], 'more than 150', [{ exclusive: '2026-01-01' }, null], 'after 2026-01-01 00:00 UTC'],
    [[null, 150], 'up to 150', [null, '2026-05-31'], 'up to 2026-05-31 00:00 UTC'],
    [[null, { exclusive: 150 }], 'less than 150', [null, { exclusive: '2026-05-31' }], 'before 2026-05-31'],
  ])('the range %j reads "%s", and its date twin %j reads "%s"', (numbers, numberWords, dates, dateWords) => {
    expect(commitValueWords({ kind: 'interval', value: numbers })).toBe(numberWords);
    expect(commitValueWords({ kind: 'interval', value: dates })).toBe(dateWords);
    expect(rangeWords(numbers, String)).toBe(numberWords);
  });

  it('a cell side that leaves an end out says it the same way', () => {
    expect(commitWords(c({ kind: 'cell', fields: ['price', 'category'], value: [[100, { exclusive: 150 }], 'Formal'] }))).toBe('price at least 100, less than 150 and category = Formal');
  });

  it.each([
    ['a marker with another key', [20, { exclusive: 30, x: 1 }]],
    ['a marker holding null', [{ exclusive: null }, 30]],
    ['a marker holding a boolean', [{ exclusive: true }, 30]],
    ['a marker holding a record', [20, { exclusive: {} }]],
  ])('%s is a value these words cannot say', (_, value) => {
    expect(commitValueWords({ kind: 'interval', value })).toBe('a value these words cannot say');
    expect(rangeWords(value, String)).toBeUndefined();
  });

  // CHANGED ON PURPOSE (a stored range says its reading): two absent ends were "a value these words cannot say".
  // No act door admits the range, a stored record can hold it, and it keeps every row: the words say so.
  it('two absent ends say that no bound is set', () => {
    expect(commitValueWords({ kind: 'interval', value: [null, null] })).toBe('any value (no bound on either side)');
    expect(rangeWords([null, null], String)).toBe('any value (no bound on either side)');
    expect(commitWords(c({ kind: 'interval', field: 'day', value: [null, null] }))).toBe('day = any value (no bound on either side)');
  });

  // THE WORDS FOLLOW THE READING: only `[null, null]` is "any value". A pair with an `undefined` end (in-process
  // only; JSON holds none) is read as malformed by both engines and keeps no row, so no words claim a bound for it.
  // CHANGED ON PURPOSE: `[1, undefined]` said "at least 1" and `[undefined, 5]` "up to 5", for a range that keeps nothing.
  it.each([
    ['both ends undefined', [undefined, undefined]],
    ['an undefined high end', [1, undefined]],
    ['an undefined low end', [undefined, 5]],
    ['null beside undefined', [null, undefined]],
  ])('%s is a value these words cannot say, as the engines keep no row for it', (_, value) => {
    expect(rangeWords(value, String)).toBeUndefined();
    expect(rangeEndWords(value, 0, String)).toBeUndefined();
    expect(rangeEndWords(value, 1, String)).toBeUndefined();
    expect(commitValueWords({ kind: 'interval', value })).toBe('a value these words cannot say');
    expect(readStoredRange(value).reads).toBe('malformed');
    const test = clauseMatcher({ kind: 'interval', field: 'v', value: value as never });
    expect([0, 1, 3, 5, 9].some((v) => test({ v }))).toBe(false);
  });

  // one day, both ends kept: one moment, said once — never a range of itself
  it('two kept ends that are one day read as the one moment they are', () => {
    expect(commitValueWords({ kind: 'interval', value: ['2026-05-31', '2026-05-31'] })).toBe('2026-05-31 00:00 UTC');
    expect(commitWords(c({ kind: 'interval', field: 'day', value: ['2026-05-31', '2026-05-31'] }))).toBe('day = 2026-05-31 00:00 UTC');
    expect(commitWords(c({ kind: 'cell', fields: ['day', 'category'], value: [['2026-05-31', '2026-05-31'], 'Formal'] }))).toBe('day 2026-05-31 00:00 UTC and category = Formal');
  });

  // Changed in this release: a `Date` was "a value these words cannot say" until the session was saved and read again.
  it.each([
    ['a point', { value: new Date(0) }, 'category = 1970-01-01T00:00:00.000Z'],
    ['a match', { kind: 'match', value: { values: [new Date(0), 'none'] } }, 'category in {1970-01-01T00:00:00.000Z, none}'],
    ['a cell side', { kind: 'cell', fields: ['day', 'category'], value: [new Date(0), 'Formal'] }, 'day = 1970-01-01T00:00:00.000Z and category = Formal'],
  ] as const)('a date in %s reads as its ISO text, live and saved', (_, input, words) => {
    expect(commitWords(c(input as Partial<CommitWordsInput>))).toBe(words);
    expect(commitWords(c(JSON.parse(JSON.stringify(input)) as Partial<CommitWordsInput>))).toBe(words);
    expect(commitValueWords({ kind: 'point', value: new Date(NaN) })).toBe('a value these words cannot say');
  });

  // ONE END SAID BY ITSELF (a brush's thumb): the words the range's sentence uses for that end
  it.each([
    [[20, 30], 0, '20'],
    [[20, 30], 1, '30'],
    [[{ exclusive: 20 }, 30], 0, 'more than 20'],
    [[20, { exclusive: 30 }], 1, 'less than 30'],
    [[{ exclusive: '2026-01-01' }, null], 0, 'after 2026-01-01 00:00 UTC'],
    [[null, { exclusive: '2026-05-31' }], 1, 'before 2026-05-31'],
    [[null, '2026-05-31'], 1, '2026-05-31 00:00 UTC'],
    [['2026-05-01', '2026-05-31'], 0, '2026-05-01'],
    [['2026-05-01', '2026-05-31T18:00:00Z'], 0, '2026-05-01 00:00 UTC'],
    [['2026-05-01T18:00:00Z', { exclusive: '2026-05-31' }], 1, 'before 2026-05-31 00:00 UTC'],
    [['apple', { exclusive: 'banana' }], 1, 'before banana'],
    [[null, '2026-05-31'], 0, undefined],
    [[20, null], 1, undefined],
    [[null, null], 0, undefined],
    [[true, 30], 1, undefined],
    [[20, 30, 40], 0, undefined],
    ['20 – 30', 0, undefined],
  ] as const)('end %j[%i] by itself reads %j', (bounds, at, words) => {
    expect(rangeEndWords(bounds, at, String)).toBe(words);
    // and it is the same piece the range's own words hold
    const whole = rangeWords(bounds, String);
    if (words !== undefined && whole !== undefined) expect(whole.replace(/ \((compared|keeps).*\)$/, '')).toContain(words);
  });

  // Changed in this release: these two said "category = ∅" and "price = (cleared)", an equality the act never
  // made (a cleared point is not the blank value). Every cleared one-column selection now reads as a match always did.
  it.each([
    ['a cleared point', c({ value: null })],
    ['a cleared interval', c({ kind: 'interval', value: null })],
    ['a cleared match', c({ kind: 'match', value: null })],
  ])('%s reads "category (cleared)"', (_, input) => {
    expect(commitWords(input)).toBe('category (cleared)');
    expect(clearsOneColumn(input)).toBe(true);
  });

  it('a null value outside the selection verbs is not a clear', () => {
    expect(clearsOneColumn(c({ viewId: 'encoding:bar', value: null }))).toBe(false);
    expect(clearsOneColumn(c({ kind: 'cell', value: null }))).toBe(false);
  });

  it('prints outside text through the strategy it is given', () => {
    const marked = (text: string): string => `<${text}>`;
    expect(commitWords(c({}), marked)).toBe('<category> = <Formal>');
    // CHANGED ON PURPOSE (a stored range says its reading): two text ends said "<a> – <b>" alone. The reading is the
    // library's own words, so it stands outside the strategy; a number is the library's own print, as it always was.
    expect(commitValueWords(c({ kind: 'interval', value: ['a', 'b'] }), marked)).toBe('<a> – <b> (compared as text)');
    expect(commitValueWords(c({ kind: 'interval', value: [20, { exclusive: 30 }] }), marked)).toBe('at least 20, less than 30');
    expect(commitValueWords(c({ kind: 'interval', value: [null, '2026-05-31'] }), marked)).toBe('up to <2026-05-31> 00:00 UTC'); // the moment is the library's words too: the strategy is handed the day as recorded
    expect(analysisLaneWords('__analysis__', 'analysis:rate', marked)).toBe('analysis <rate>');
    expect(analysisLaneWords('price', 'analysis:rate')).toBeUndefined();
    expect(asGiven('x')).toBe('x');
  });

  it('the two-column kinds name their own columns', () => {
    expect(isSelfDescribingKind('cell')).toBe(true);
    expect(isSelfDescribingKind('neighbourhood')).toBe(true);
    expect(isSelfDescribingKind('point')).toBe(false);
  });
});
