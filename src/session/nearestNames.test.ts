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
 * | one character asked                                    | only names that are it or start with it |
 * | an asked or known text past 128 characters             | the prefix rule only; no edit distance  |
 */
import { describe, expect, it } from 'vitest';
import { closenessOf, closestNames, FUZZY_MAX_CHARACTERS, type KnownName } from './nearestNames.js';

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
    expect(names('xy', [{ name: 'xz' }])).toEqual(['xz']); // two characters: one edit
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

  it('one character asked: only a name that is it or starts with it — never a label, a word, or an edit', () => {
    const known = [{ name: 'y' }, { name: 'Xylo' }, { name: 'q', label: 'x' }, { name: 'a', label: 'x ray' }, { name: 'x' }];
    expect(names('x', known)).toEqual(['x', 'Xylo']);
    expect(names('𝒳', [{ name: '𝒳z' }, { name: 'z' }])).toEqual(['𝒳z']);
  });

  it('past 128 characters no edit distance is worked out: zero steps, and only the prefix rule matches', () => {
    expect(FUZZY_MAX_CHARACTERS).toBe(128);
    const long = 'x'.repeat(6000);
    // one edit apart, and the edit distance would say so: the bound keeps it out
    expect(closenessOf(long, 'x'.repeat(5999) + 'y')).toEqual({ steps: 0 });
    expect(closenessOf('x'.repeat(5000), long)).toEqual({ score: 1000, steps: 0 }); // the prefix rule, linear
    expect(closenessOf('abcd', 'abce' + 'z'.repeat(FUZZY_MAX_CHARACTERS))).toEqual({ steps: 0 });
    expect(names(long.slice(1) + 'y', [{ name: long }])).toEqual([]);
    // at the limit the work is at most limit × limit steps, and the rule still answers
    const at = 'a'.repeat(FUZZY_MAX_CHARACTERS);
    expect(closenessOf(at, at.slice(1) + 'b')).toEqual({ score: 1, steps: FUZZY_MAX_CHARACTERS * FUZZY_MAX_CHARACTERS });
    expect(closenessOf('ab', 'ax')).toEqual({ score: 1, steps: 4 });
    expect(closenessOf('abcdef', 'uvwxyz')).toEqual({ steps: 36 });
    expect(closenessOf('abc', 'abcdefgh')).toEqual({ score: 5, steps: 0 });
    expect(closenessOf('ab', 'abcdefgh')).toEqual({ steps: 0 }); // too short for a prefix, too far for an edit
  });

  it('characters are counted as code points', () => {
    expect(names('𝒳y', [{ name: '𝒳z' }])).toEqual(['𝒳z']);
  });
});
