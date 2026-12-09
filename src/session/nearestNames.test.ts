/**
 * `closestNames` — the rule, case by case, with an oracle written here.
 *
 * | case                                                   | answer                                  |
 * |--------------------------------------------------------|-----------------------------------------|
 * | only the case differs                                  | that name, first                        |
 * | one character replaced, inserted, deleted or swapped   | that name                               |
 * | more edits than a third of the asked length (min 1)    | not close                               |
 * | the start of a name, 3 characters or more              | that name (a shorter start is not)      |
 * | a word of the label, or of the name                    | that name                               |
 * | several close                                          | closest first, ties in the given order  |
 * | more than the limit close                              | the limit, closest first                |
 * | nothing close, an empty ask, a limit below 1           | empty                                   |
 */
import { describe, expect, it } from 'vitest';
import { closestNames, type KnownName } from './nearestNames.js';

const names = (asked: string, known: readonly KnownName[], limit?: number) => closestNames(asked, known, limit).map((k) => k.name);
const KNOWN: KnownName[] = [
  { name: 'scatter', label: 'Price × rating' },
  { name: 'bar', label: 'Category' },
  { name: 'cluster', label: 'Cluster picker' },
  { name: 'display', label: 'Readout (display only)' },
  { name: 'net~edges' },
];

describe('closestNames', () => {
  it.each([
    ['only the case differs', 'SCATTER', ['scatter']],
    ['a replaced character', 'scatler', ['scatter']],
    ['an inserted character', 'barr', ['bar']],
    ['a deleted character', 'clster', ['cluster']],
    ['two neighbours swapped count as one edit', 'sactter', ['scatter']],
    ['the start of a name', 'disp', ['display']],
    ['a word of the label', 'rating', ['scatter']],
    ['a word of the label, misspelt', 'ratnig', ['scatter']],
    ['a word of a layer address', 'edges', ['net~edges']],
    ['a word of the label, any case', 'CATEGORY', ['bar']],
  ])('%s', (_name, asked, expected) => {
    expect(names(asked, KNOWN)).toEqual(expected);
  });

  it.each([
    ['two edits on a five-character ask', 'sactr'],
    ['a start of two characters', 'di'],
    ['twelve random letters', 'qwzxkvbnmplh'],
    ['an empty ask', ''],
  ])('not close: %s', (_name, asked) => {
    expect(names(asked, KNOWN)).toEqual([]);
  });

  it('the bound grows with the asked length: a third of it, at least one', () => {
    const known = [{ name: 'abcdefghi' }];
    expect(names('abcdefxyz', known)).toEqual(['abcdefghi']); // 9 characters: three edits
    expect(names('abcdewxyz', known)).toEqual([]); // four
    expect(names('x', [{ name: 'y' }])).toEqual(['y']); // one character: one edit
  });

  it('closest first, ties in the order given, at most the limit; a limit below 1 answers nothing', () => {
    const known = ['b1', 'a1', 'a12', 'a', 'a123', 'zz'].map((name) => ({ name }));
    expect(names('a1', known)).toEqual(['a1', 'b1', 'a12', 'a']);
    expect(names('a1', known, 2)).toEqual(['a1', 'b1']);
    expect(names('a1', known, 0)).toEqual([]);
    const many = Array.from({ length: 9 }, (_, i) => ({ name: `colour${i}` }));
    expect(names('colour', many)).toHaveLength(5);
  });

  it('a blank label is no text to match; a label finds the name it belongs to', () => {
    expect(names('blank', [{ name: 'q', label: '   ' }])).toEqual([]);
    expect(closestNames('pricey', [{ name: 'v1', label: 'Price' }])).toEqual([{ name: 'v1', label: 'Price' }]);
  });

  it('a name scores its closest text, whichever text comes first', () => {
    // `ratings` is the second name itself (0) and a prefix of its label (2): the name, read first, decides,
    // so it comes before `q`, whose only close text is its label (1).
    expect(closestNames('ratings', [{ name: 'q', label: 'ratingss' }, { name: 'ratings', label: 'ratingsss' }]).map((k) => k.name)).toEqual(['ratings', 'q']);
  });

  it('characters are counted as code points', () => {
    expect(names('𝒳y', [{ name: '𝒳z' }])).toEqual(['𝒳z']);
  });
});
