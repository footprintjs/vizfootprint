/**
 * THE WORDS OF A CLEAR OF SEVERAL SELECTIONS — "cleared 3 selections: price, region, date".
 *
 * | given                               | words                                               |
 * |-------------------------------------|-----------------------------------------------------|
 * | a list of fields                    | the count, then each field, cut by the list rule    |
 * | a list of one                       | "cleared 1 selection: …"                            |
 * | a list with an entry it cannot read | the count alone                                     |
 * | not a list, or an empty one         | no words (`undefined`)                              |
 */
import { describe, expect, it } from 'vitest';
import { clearAllWords, clearedCount } from './clearAllWords.js';

const say = (text: string): string => text;
const entry = (field: string) => ({ viewId: field, kind: 'point', field });

describe('clearAllWords', () => {
  it('says how many and which, in the order cleared, cut by the one list rule', () => {
    const three = [entry('price'), entry('region'), entry('date')];
    expect(clearAllWords(three, say)).toBe('cleared 3 selections: price, region, date');
    expect(clearAllWords(three, say, 1)).toBe('cleared 3 selections: price, and 2 more');
    expect(clearAllWords(three, (t) => `“${t}”`)).toBe('cleared 3 selections: “price”, “region”, “date”');
  });

  it('a list of one is one selection', () => {
    expect(clearAllWords([entry('price')], say)).toBe('cleared 1 selection: price');
  });

  it('a list it cannot read every field of is said by its count alone', () => {
    expect(clearAllWords([entry('price'), null, { field: 4 }, 'x'], say)).toBe('cleared 4 selections');
  });

  it.each([[undefined], [null], [[]], ['all'], [{ length: 2 }]])('%j is no clear of several selections', (clears) => {
    expect(clearAllWords(clears, say)).toBeUndefined();
    expect(clearedCount(clears)).toBeUndefined();
  });
});
