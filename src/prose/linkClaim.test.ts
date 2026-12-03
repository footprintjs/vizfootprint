/**
 * "Check this number": the one number a link's words state, read by the
 * door's own digit rule, and how a claim follows an edit.
 *
 * | words                 | wordsNumber          | why                                               |
 * |-----------------------|----------------------|---------------------------------------------------|
 * | `3 orders`            | 3                    | one run                                           |
 * | `1,204 rows`, `1 204` | 1204                 | a grouping separator before exactly three digits  |
 * | `3 of 3`              | 3                    | two runs, one number                              |
 * | `3 of 4`, `1.204`     | several              | the door would accept a claim of either           |
 * | `٣ طلبات`             | 3                    | any decimal digit, by its value                   |
 * | `three orders`        | no-digits            | the library does not read words                   |
 * | 2^53 as digits        | too-large            | past a claim's whole number                       |
 */
import { describe, expect, it } from 'vitest';
import { claimAfterEdit, spanDigitsAgree, wordsNumber } from './index.js';

describe('wordsNumber', () => {
  it('reads one number by the digit rule, or says why there is none', () => {
    expect(wordsNumber('3 orders')).toEqual({ value: 3 });
    expect(wordsNumber('1,204 rows')).toEqual({ value: 1204 });
    expect(wordsNumber(new Intl.NumberFormat('fr-FR').format(1204))).toEqual({ value: 1204 });
    expect(wordsNumber(new Intl.NumberFormat('ar-EG').format(1234567))).toEqual({ value: 1234567 });
    expect(wordsNumber('3 of 3')).toEqual({ value: 3 });
    expect(wordsNumber('٣ طلبات')).toEqual({ value: 3 });
    expect(wordsNumber('3 of 4')).toEqual({ reason: 'several' });
    expect(wordsNumber('1.204')).toEqual({ reason: 'several' });
    expect(wordsNumber('three orders')).toEqual({ reason: 'no-digits' });
    expect(wordsNumber('9007199254740992 rows')).toEqual({ reason: 'too-large' });
    expect(wordsNumber('9007199254740991 rows')).toEqual({ value: 9007199254740991 });
  });
  it('every value it reads is one the door accepts for those words', () => {
    for (const words of ['3 orders', '1,204 rows', '3 of 3', '0', '12 345']) {
      const n = wordsNumber(words);
      expect('value' in n && spanDigitsAgree(words, n.value)).toBe(true);
    }
  });
});

describe('claimAfterEdit: a claim follows the words, never outlives them', () => {
  const rows = (value: number, table?: string) => ({ measure: 'rows' as const, value, ...(table !== undefined ? { table } : {}) });
  it('a fresh link: the words\' one number, or no claim', () => {
    expect(claimAfterEdit({ words: '3 orders', commit: 's2' })).toEqual(rows(3));
    expect(claimAfterEdit({ words: '3 of 4', commit: 's2' })).toBeUndefined();
    expect(claimAfterEdit({ words: 'three', commit: 's2' })).toBeUndefined();
  });
  it('words and target unchanged: the stored claim is kept as stored while the door reads the words as agreeing (3 of 4 keeps 3)', () => {
    const claim = rows(3, 'orders');
    expect(claimAfterEdit({ words: '3 of 4', commit: 's2' }, { words: '3 of 4', commit: 's2', claim })).toBe(claim);
    expect(claimAfterEdit({ words: 'three orders', commit: 's2' }, { words: 'three orders', commit: 's2', claim })).toBe(claim);
  });
  it('words changed and still stating the one value: the stored claim itself', () => {
    const claim = rows(3, 'orders');
    expect(claimAfterEdit({ words: '3 big orders', commit: 's2' }, { words: '3 orders', commit: 's2', claim })).toBe(claim);
    expect(claimAfterEdit({ words: '3 orders', commit: 's2' }, { words: '3 of 4', commit: 's2', claim })).toBe(claim);
  });
  it('edited words follow the rule freshly typed words follow: several numbers, even with the value among them, give no claim', () => {
    const claim = rows(3);
    expect(claimAfterEdit({ words: '3 of 4 orders', commit: 's2' }, { words: '3 orders', commit: 's2', claim })).toBeUndefined();
    expect(claimAfterEdit({ words: '3 of 5', commit: 's2' }, { words: '3 of 4', commit: 's2', claim })).toBeUndefined();
    expect(claimAfterEdit({ words: '3 of 4 orders', commit: 's2' })).toBeUndefined(); // the same as typed fresh
  });
  it('words changed so the digits disagree: the value follows the words (the table stays), or the claim is dropped', () => {
    expect(claimAfterEdit({ words: '4 orders', commit: 's2' }, { words: '3 orders', commit: 's2', claim: rows(3, 'orders') })).toEqual(rows(4, 'orders'));
    expect(claimAfterEdit({ words: '4 of 5', commit: 's2' }, { words: '3 orders', commit: 's2', claim: rows(3) })).toBeUndefined();
    expect(claimAfterEdit({ words: 'three big orders', commit: 's2' }, { words: 'three orders', commit: 's2', claim: rows(3) }), 'no digits left: nothing shows the value').toBeUndefined();
  });
  it('a stored claim the words never showed (a hand-written log) is not kept: the value follows the words', () => {
    expect(claimAfterEdit({ words: '8 dresses', commit: 's2' }, { words: '8 dresses', commit: 's2', claim: rows(9) })).toEqual(rows(8));
  });
  it('the target changed: kept only by what the words show', () => {
    expect(claimAfterEdit({ words: '3 orders', commit: 's1' }, { words: '3 orders', commit: 's2', claim: rows(3, 't') })).toEqual(rows(3, 't'));
    expect(claimAfterEdit({ words: 'three orders', commit: 's1' }, { words: 'three orders', commit: 's2', claim: rows(3) })).toBeUndefined();
  });
});
