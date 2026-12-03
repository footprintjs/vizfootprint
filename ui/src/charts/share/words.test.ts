/**
 * THE WORDS, one row per state (a bar says no unit, a histogram says its own, here `rows`):
 *
 * | state                 | visible label | name and tooltip, bar           | name and tooltip, histogram           |
 * |-----------------------|---------------|---------------------------------|---------------------------------------|
 * | none                  | the total     | `3`                             | `3 rows`                              |
 * | known 1 of 3          | `1 of 3`      | `1 of 3 highlighted`            | `1 of 3 rows highlighted`             |
 * | known 0 of 3          | `0 of 3`      | `0 of 3 highlighted`            | `0 of 3 rows highlighted`             |
 * | unknown, total 3      | `? of 3`      | `3, highlighted part not known` | `3 rows, highlighted part not known`  |
 * | a label that does not fit its slot | every mark keeps its total alone; the name and tooltip are unchanged |
 */
import { describe, expect, it } from 'vitest';
import { VALUE_CHAR_PX } from '../tickFit.js';
import { sharesOf, type Share } from './rule.js';
import { countText, countWords, shareLabel, shareLabels, shareTip, unknownInName } from './words.js';

const none: Share = { state: 'none' };
const known = (part: number, total: number): Share => ({ state: 'known', part, total });
const unknown = (total: number): Share => ({ state: 'unknown', total });

describe('countText — a count as words', () => {
  it('a whole number is written as it is, at any size', () => {
    expect([0, 1, 100000, 1234567890123456].map(countText)).toEqual(['0', '1', '100000', '1234567890123456']);
  });
  it('a fraction loses a float’s tail and nothing else', () => {
    expect(countText(0.1 + 0.2)).toBe('0.3');
    expect(countText(1.5)).toBe('1.5');
    expect(countText(1234567.5)).toBe('1234567.5');
    expect(countText(1e-9)).toBe('1e-9');
  });
});

describe('the words of one mark', () => {
  it('the visible label: N of T, or ? of T when the part is not known', () => {
    expect(shareLabel({ state: 'known', part: 1, total: 3 })).toBe('1 of 3');
    expect(shareLabel({ state: 'known', part: 0, total: 3 })).toBe('0 of 3');
    expect(shareLabel({ state: 'known', part: 0.1 + 0.2, total: 9 })).toBe('0.3 of 9');
    expect(shareLabel({ state: 'unknown', total: 3 })).toBe('? of 3');
  });

  it('the name and tooltip count: the total alone with no share, "highlighted" with one — never "selected"', () => {
    expect(countWords(none, 3)).toBe('3');
    expect(countWords(none, 3, 'rows')).toBe('3 rows');
    expect(countWords(known(1, 3), 3)).toBe('1 of 3 highlighted');
    expect(countWords(known(0, 3), 3, 'rows')).toBe('0 of 3 rows highlighted');
    expect(countWords(known(3, 3), 3, 'rows')).toBe('3 of 3 rows highlighted');
    expect(countWords(unknown(3), 3)).toBe('3, highlighted part not known');
    expect(countWords(unknown(3), 3, 'rows')).toBe('3 rows, highlighted part not known');
    for (const share of [known(1, 3), unknown(3)]) expect(countWords(share, 3, 'rows')).not.toContain('selected');
  });

  it('with no share the total is written exactly as the chart held it, float tail and all — the ordinary chart is not this folder’s to reword', () => {
    expect(countWords(none, 0.1 + 0.2)).toBe('0.30000000000000004');
  });

  it('a tooltip that names no count gains the count only while there is a share', () => {
    expect(shareTip(none)).toBe('');
    expect(shareTip(known(1, 3))).toBe(' · 1 of 3 highlighted');
    expect(shareTip(unknown(3))).toBe(' · 3, highlighted part not known');
  });
});

describe('unknownInName — the one counted sentence for the chart’s accessible name', () => {
  const bars = ['bar', 'bars'] as const;
  it('none while every part is known, or the chart is not live', () => {
    expect(unknownInName(sharesOf([{ sent: 1, total: 3 }, { sent: 0, total: 2 }]), bars)).toEqual([]);
    expect(unknownInName(sharesOf([{ sent: undefined, total: 3 }]), bars)).toEqual([]);
  });
  it('counts the marks it is not known for, of the marks the chart has', () => {
    const nine = Array.from({ length: 9 }, (_, i) => ({ sent: i < 7 ? 1 : 'x', total: 3 }));
    expect(unknownInName(sharesOf(nine), bars)).toEqual(['highlighted part not known for 2 of 9 bars']);
    expect(unknownInName(sharesOf([{ sent: 9, total: 3 }]), bars)).toEqual(['highlighted part not known for 1 of 1 bar']);
    expect(unknownInName(sharesOf([{ sent: 9, total: 3 }, undefined, { sent: 1, total: 3 }]), ['bin', 'bins'])).toEqual(['highlighted part not known for 1 of 2 bins']);
  });
});

describe('shareLabels — the fit rule, all or nothing', () => {
  const wide = (text: string): number => text.length * VALUE_CHAR_PX;
  it('every share label is drawn when each fits its own slot; a mark with no share keeps its total', () => {
    expect(shareLabels([known(1, 3), none, unknown(2)], [wide('1 of 3'), 0, wide('? of 2')])).toEqual(['1 of 3', undefined, '? of 2']);
  });
  it('one label a hair too wide for its slot sends EVERY mark back to its total', () => {
    expect(shareLabels([known(1, 3), known(12, 300)], [200, wide('12 of 300') - 0.01])).toEqual([undefined, undefined]);
    expect(shareLabels([known(1, 3), known(12, 300)], [200, wide('12 of 300')])).toEqual(['1 of 3', '12 of 300']);
  });
  it('each label is measured against its OWN slot, so unequal slots are read one by one', () => {
    expect(shareLabels([known(1, 3), known(1, 3)], [wide('1 of 3'), wide('1 of 3') - 1])).toEqual([undefined, undefined]);
  });
  it('an ordinary chart asks for nothing', () => {
    expect(shareLabels([none, none], [1, 1])).toEqual([undefined, undefined]);
  });
});
