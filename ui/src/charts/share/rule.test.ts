/**
 * THE RULE, one row per case (`sent` is what the host sent for a mark whose total is 4):
 *
 * | what the host sent            | chart not live | chart live                   |
 * |-------------------------------|----------------|------------------------------|
 * | nothing, or `null`            | none           | unknown (others carry one)   |
 * | 0                             | —              | known 0 of 4                 |
 * | 1, 1.5, 4                     | —              | known                        |
 * | 5 (over the total)            | —              | unknown, never 4 of 4        |
 * | -1, NaN, Infinity, -Infinity  | —              | unknown, never drawn         |
 * | '2', true, an object          | —              | unknown, never 0 of 4        |
 * | 4.000000000000001 (prints `4`) | —             | known and FULL: part is 4    |
 * | anything, on a total of 0 or below | none      | none                         |
 * | anything, on a total that is not a finite number ('4', NaN, absent) | none | UNKNOWN, never an ordinary mark |
 */
import { describe, expect, it } from 'vitest';
import { countText, namedField, sentCount, shareOf, sharesOf } from './rule.js';

describe('shareOf — one mark of a chart whose highlight is live', () => {
  it.each([
    [0, { state: 'known', part: 0, total: 4 }],
    [1, { state: 'known', part: 1, total: 4 }],
    [1.5, { state: 'known', part: 1.5, total: 4 }],
    [4, { state: 'known', part: 4, total: 4 }],
  ] as const)('%s of 4 is KNOWN, as sent', (sent, share) => {
    expect(shareOf(sent, 4)).toEqual(share);
  });

  it.each([
    ['absent', undefined],
    ['null', null],
    ['over the total', 5],
    ['just over the total', 4.000001],
    ['negative', -1],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['-Infinity', Number.NEGATIVE_INFINITY],
    ['a string of digits', '2'],
    ['a boolean', true],
    ['an object', { count: 2 }],
  ])('%s is UNKNOWN: never clamped, never zero', (_name, sent) => {
    expect(shareOf(sent, 4)).toEqual({ state: 'unknown', total: 4 });
  });

  it.each([
    ['zero', 0],
    ['negative zero', -0],
    ['negative', -3],
  ])('a total that is %s has no part to be of: NONE, whatever was sent', (_name, total) => {
    for (const sent of [0, 1, undefined, 'x', Number.NaN]) expect(shareOf(sent, total)).toEqual({ state: 'none' });
  });

  it.each([
    ['a string of digits', '5'],
    ['NaN', Number.NaN],
    ['Infinity', Number.POSITIVE_INFINITY],
    ['absent', undefined],
    ['null', null],
    ['an object', { count: 5 }],
  ])('a total that is %s cannot be measured: UNKNOWN whatever was sent, carrying the total as it came — never none, never known', (_name, total) => {
    for (const sent of [0, 1, 5, undefined, 'x', Number.NaN]) expect(shareOf(sent, total)).toEqual({ state: 'unknown', total });
  });

  describe('ONE reading of a float’s tail: a part the words print equal to the total IS the total', () => {
    it('0.1 + 0.2 of 0.3 is over the total by one unit in the last place, prints `0.3`, and is KNOWN and FULL', () => {
      expect(0.1 + 0.2).toBeGreaterThan(0.3);
      expect(shareOf(0.1 + 0.2, 0.3)).toEqual({ state: 'known', part: 0.3, total: 0.3 });
    });
    it('a part a hair UNDER the total that prints as the total is full too: the picture and the words agree', () => {
      expect(shareOf(2.9999999999999, 3)).toEqual({ state: 'known', part: 3, total: 3 });
      expect(shareOf(3.0000000000001, 3)).toEqual({ state: 'known', part: 3, total: 3 });
    });
    it('a part the words print as another number is read as sent: known below the total, unknown above it', () => {
      expect(shareOf(2.99999, 3)).toEqual({ state: 'known', part: 2.99999, total: 3 });
      expect(shareOf(3.00001, 3)).toEqual({ state: 'unknown', total: 3 });
      expect(shareOf(4.000001, 4)).toEqual({ state: 'unknown', total: 4 });
    });
    it('countText: a whole number keeps every digit at any size, anything else has 12 significant digits, and the thousands are grouped', () => {
      expect([0, 1, 100000, 1234567890123456].map(countText)).toEqual(['0', '1', '100,000', '1,234,567,890,123,456']);
      expect(countText(0.1 + 0.2)).toBe('0.3');
      expect(countText(1.5)).toBe('1.5');
      expect(countText(1234567.5)).toBe('1,234,567.5');
      expect(countText(1e-9)).toBe('1e-9');
      // the 12 digits are the rule's stated limit: a thirteenth is rounded away
      expect(countText(1234567890123.45)).toBe('1,234,567,890,120');
      expect(countText(Number.NaN)).toBe('NaN');
    });
  });
});

describe('sharesOf — a whole chart', () => {
  it('is NOT LIVE while no mark carries anything: every share is none, whatever the totals', () => {
    for (const sent of [undefined, null]) {
      expect(sharesOf([{ sent, total: 3 }, { sent, total: 0 }, undefined])).toEqual({ live: false, shares: [{ state: 'none' }, { state: 'none' }, { state: 'none' }], marks: 2, unknown: 0 });
    }
    expect(sharesOf([])).toEqual({ live: false, shares: [], marks: 0, unknown: 0 });
  });

  it('is LIVE once one mark carries anything at all, and then a mark carrying nothing is unknown, not zero', () => {
    const read = sharesOf([{ sent: 1, total: 3 }, { sent: undefined, total: 2 }, { sent: null, total: 1 }, { sent: 0, total: 1 }]);
    expect(read.live).toBe(true);
    expect(read.shares.map((s) => s.state)).toEqual(['known', 'unknown', 'unknown', 'known']);
    expect([read.marks, read.unknown]).toEqual([4, 2]);
  });

  it('a value that cannot be read still makes the chart live: it was sent', () => {
    for (const sent of ['2', Number.NaN, -1, 99, false]) {
      const read = sharesOf([{ sent, total: 3 }, { sent: undefined, total: 2 }]);
      expect(read).toMatchObject({ live: true, marks: 2, unknown: 2 });
    }
  });

  it('a slot with no mark is none and is not counted; a mark with a total of zero is counted as a mark and has no share', () => {
    const read = sharesOf([undefined, { sent: 1, total: 2 }, { sent: 5, total: 0 }, { sent: 'x', total: 2 }]);
    expect(read.shares.map((s) => s.state)).toEqual(['none', 'known', 'none', 'unknown']);
    expect([read.marks, read.unknown]).toEqual([3, 1]);
  });

  it('a mark whose total is not a finite number is unknown on a LIVE chart and counted, whatever was sent for it; on a chart that is not live it is none like the rest', () => {
    const read = sharesOf([{ sent: 2, total: '4' }, { sent: 1, total: 2 }]);
    expect(read.shares).toEqual([{ state: 'unknown', total: '4' }, { state: 'known', part: 1, total: 2 }]);
    expect([read.marks, read.unknown]).toEqual([2, 1]);
    expect(sharesOf([{ sent: undefined, total: '4' }, { sent: null, total: 2 }])).toEqual({ live: false, shares: [{ state: 'none' }, { state: 'none' }], marks: 2, unknown: 0 });
  });
});

describe('the renderer door', () => {
  it('namedField: an option names a field only when it is a non-empty string', () => {
    expect(namedField('bright')).toBe('bright');
    for (const option of [undefined, '', null, 0, true, {}]) expect(namedField(option)).toBeUndefined();
  });

  it('sentCount: nothing for nothing, the number for a number, NaN for anything else that was sent', () => {
    expect(sentCount(undefined)).toBeUndefined();
    expect(sentCount(null)).toBeUndefined();
    for (const n of [0, 2, -1, 1.5, Number.POSITIVE_INFINITY]) expect(sentCount(n)).toBe(n);
    for (const cell of ['2', '', true, false, {}, []]) expect(sentCount(cell)).toBeNaN();
    expect(sentCount(Number.NaN)).toBeNaN();
  });
});
