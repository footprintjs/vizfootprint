/**
 * THE WORDS, one row per state (a bar with no measure says no unit, a histogram says its own, here `rows`):
 *
 * | state                 | visible label | name and tooltip, bar           | name and tooltip, histogram           |
 * |-----------------------|---------------|---------------------------------|---------------------------------------|
 * | none                  | the total     | `3`                             | `3 rows`                              |
 * | known 1 of 3          | `1 of 3`      | `1 of 3 highlighted`            | `1 of 3 rows highlighted`             |
 * | known 0 of 3          | `0 of 3`      | `0 of 3 highlighted`            | `0 of 3 rows highlighted`             |
 * | unknown, total 3      | `? of 3`      | `3, highlighted part not known` | `3 rows, highlighted part not known`  |
 * | unknown, total `'4'`  | `? of 4`      | `4, highlighted part not known` | `4 rows, highlighted part not known`  |
 * | a full part           | the total's own text twice: `0.30000000000000004 of 0.30000000000000004` |
 * | a label that does not fit its slot | every mark keeps its total alone; the name and tooltip are unchanged |
 * | a unit that is a word (`flights`)  | said in the name and the tooltip only: `3,775 flights` |
 * | a unit that is a sign (`%`)        | against its number in all three: `13.3%`, `1 of 3%`    |
 *
 * A TOTAL is written as the chart writes it without a highlight, always. A PART
 * is written to 12 significant digits (`countText`, `rule.ts`).
 */
import { describe, expect, it } from 'vitest';
import { VALUE_CHAR_PX } from '../tickFit.js';
import { sharesOf, type Share } from './rule.js';
import { countWords, shareLabel, shareLabels, shareTip, totalText, unknownInName } from './words.js';

const none: Share = { state: 'none' };
const known = (part: number, total: number) => ({ state: 'known', part, total }) as const satisfies Share;
const unknown = (total: unknown) => ({ state: 'unknown', total }) as const satisfies Share;

describe('totalText — a total reads the same whether the chart is live or not', () => {
  it('is the text the ordinary chart writes, float tail, thirteenth digit and all', () => {
    for (const [total, text] of [
      [3, '3'],
      [3775, '3,775'],
      [0.1 + 0.2, '0.30000000000000004'],
      [1234567890123.45, '1,234,567,890,123.45'],
      [999999999999.4, '999,999,999,999.4'],
      [1e21, '1e+21'],
    ] as const) {
      expect(totalText(total)).toBe(text);
      expect(countWords(none, total)).toBe(text);
      expect(countWords(unknown(total), total)).toBe(`${text}, highlighted part not known`);
      expect(shareLabel(known(0, total))).toBe(`0 of ${text}`);
    }
  });
  it('a total that is not a number is written as it came', () => {
    expect(totalText('4')).toBe('4');
    expect(shareLabel(unknown('4'))).toBe('? of 4');
    expect(countWords(unknown('4'), '4', 'rows')).toBe('4 rows, highlighted part not known');
    expect(shareTip(unknown('4'))).toBe(' · 4, highlighted part not known');
  });
});

describe('the words of one mark', () => {
  it('the visible label: N of T, or ? of T when the part is not known', () => {
    expect(shareLabel({ state: 'known', part: 1, total: 3 })).toBe('1 of 3');
    expect(shareLabel({ state: 'known', part: 0, total: 3 })).toBe('0 of 3');
    expect(shareLabel({ state: 'known', part: 0.1 + 0.2, total: 9 })).toBe('0.3 of 9');
    expect(shareLabel({ state: 'unknown', total: 3 })).toBe('? of 3');
  });

  it('a FULL part is written as its total is, so the two numbers of `T of T` are one text', () => {
    expect(shareLabel(known(3, 3))).toBe('3 of 3');
    const tail = 0.1 + 0.2;
    expect(shareLabel(known(tail, tail))).toBe('0.30000000000000004 of 0.30000000000000004');
    expect(countWords(known(tail, tail), tail)).toBe('0.30000000000000004 of 0.30000000000000004 highlighted');
    // …while a part that is not full is a count, to 12 digits, beside the total as the chart writes it
    expect(shareLabel(known(0.1, tail))).toBe('0.1 of 0.30000000000000004');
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

  it('a unit word given as a pair agrees with the total: one point, two points; a single word is said as given', () => {
    const points = { one: 'point', many: 'points' } as const;
    expect(countWords(none, 1, points)).toBe('1 point');
    expect(countWords(none, 0, points)).toBe('0 points');
    expect(countWords(none, 2, points)).toBe('2 points');
    expect(countWords(known(0, 1), 1, points)).toBe('0 of 1 point highlighted');
    expect(countWords(known(1, 2), 2, points)).toBe('1 of 2 points highlighted');
    expect(countWords(unknown(1), 1, points)).toBe('1 point, highlighted part not known');
    expect(countWords(none, 1, 'rows')).toBe('1 rows');
  });

  it('a unit that is a sign stands against its number; a unit that is a word follows a space', () => {
    expect(countWords(none, 13.3, '%')).toBe('13.3%');
    expect(countWords(none, 3775, 'flights')).toBe('3,775 flights');
    expect(countWords(known(1, 3), 3, '%')).toBe('1 of 3% highlighted');
    expect(countWords(unknown(3), 3, '%')).toBe('3%, highlighted part not known');
    expect(shareTip(known(1, 3), 'flights')).toBe(' · 1 of 3 flights highlighted');
    expect(shareTip(unknown(3), '%')).toBe(' · 3%, highlighted part not known');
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
  it('a label carries the unit only when it is a sign, and is measured with it', () => {
    expect(shareLabels([known(1, 3), none, unknown(2)], [200, 0, 200], '%')).toEqual(['1 of 3%', undefined, '? of 2%']);
    expect(shareLabels([known(1, 3)], [wide('1 of 3')], '%')).toEqual([undefined]);
    expect(shareLabels([known(1, 3)], [wide('1 of 3')], 'flights')).toEqual(['1 of 3']);
  });
  it('an ordinary chart asks for nothing', () => {
    expect(shareLabels([none, none], [1, 1])).toEqual([undefined, undefined]);
  });
});
