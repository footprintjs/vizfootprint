import { describe, expect, it } from 'vitest';
import { analysisLaneWords, asGiven, clearsOneColumn, commitValueWords, commitWords, isSelfDescribingKind, rangeWords, type CommitWordsInput } from './commitWords.js';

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

  // THE RANGE WORDS TABLE, every row, numbers and dates — the one owner a chip, a sentence and a chart's range in force say
  it.each([
    [[20, 30], '20 – 30', ['2026-01-01', '2026-02-01'], '2026-01-01 – 2026-02-01'],
    [[20, { exclusive: 30 }], 'at least 20, less than 30', ['2026-01-01', { exclusive: '2026-02-01' }], 'from 2026-01-01, before 2026-02-01'],
    [[{ exclusive: 20 }, 30], 'more than 20, up to 30', [{ exclusive: '2026-01-01' }, '2026-02-01'], 'after 2026-01-01, up to 2026-02-01'],
    [[{ exclusive: 20 }, { exclusive: 30 }], 'more than 20, less than 30', [{ exclusive: '2026-01-01' }, { exclusive: '2026-02-01' }], 'after 2026-01-01, before 2026-02-01'],
    [[150, null], 'at least 150', ['2026-01-01', null], 'at least 2026-01-01'],
    [[{ exclusive: 150 }, null], 'more than 150', [{ exclusive: '2026-01-01' }, null], 'after 2026-01-01'],
    [[null, 150], 'up to 150', [null, '2026-05-31'], 'up to 2026-05-31'],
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
    ['two absent ends', [null, null]],
  ])('%s is a value these words cannot say', (_, value) => {
    expect(commitValueWords({ kind: 'interval', value })).toBe('a value these words cannot say');
    expect(rangeWords(value, String)).toBeUndefined();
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
    expect(commitValueWords(c({ kind: 'interval', value: ['a', 'b'] }), marked)).toBe('<a> – <b>');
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
