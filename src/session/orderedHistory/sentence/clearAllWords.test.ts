/**
 * THE WORDS OF A CLEAR OF SEVERAL SELECTIONS — "cleared 3 selections: price, region, date".
 *
 * | given                               | words                                               |
 * |-------------------------------------|-----------------------------------------------------|
 * | a list of fields                    | the count, then each field, cut by the list rule    |
 * | a list of one                       | "cleared 1 selection: …"                            |
 * | a list with an entry it cannot read | the count alone                                     |
 * | not a list, or an empty one         | no words (`undefined`)                              |
 * | the commit, through `commitWords` / `commitValueWords` / `actSentence` | these words, from the one owner (`commitBody`); never its value slot's `∅` |
 * | the id alone, no `clears`           | an ordinary selection's words                       |
 * | the host's `labels`                 | each selection followed by its view's chart label, so two views on one column read apart |
 */
import { describe, expect, it } from 'vitest';
import { clearAllWords, clearedCount } from './clearAllWords.js';
import { commitValueWords, commitWords } from './commitWords.js';
import { actSentence } from './actSentence.js';

const say = (text: string): string => text;
const entry = (field: string) => ({ viewId: field, kind: 'point', field }) as const;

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

describe('the commit of a clear of several selections has one owner of its words', () => {
  const commit = { viewId: 'selections:clear', kind: 'point', field: '*', value: null, clears: [entry('price'), entry('region'), entry('date')] } as const;
  it('the chip, the value and the sentence say what it cleared, cut by the caller\'s list rule — never its value slot', () => {
    expect(commitWords(commit)).toBe('cleared 3 selections: price, region, date');
    expect(commitWords(commit, say, { listed: 1 })).toBe('cleared 3 selections: price, and 2 more');
    expect(commitValueWords(commit)).toBe('cleared 3 selections: price, region, date');
    expect(commitValueWords({ kind: 'point', value: null })).toBe('∅'); // a value alone, with no id and no list, is not this commit
    expect(actSentence({ kind: 'clear', viewId: 'selections:clear', field: '*', value: null, clears: commit.clears, by: 'user', computedBy: 'user' } as never, { listed: 2 })).toBe('user: cleared 3 selections: price, region, and 1 more');
    // a list these words cannot read: that it cleared selections, no more
    expect(commitWords({ ...commit, clears: [] as never })).toBe('cleared selections');
  });

  it('the id alone, with no `clears`, is an ordinary selection\'s record and reads as one', () => {
    expect(commitWords({ viewId: 'selections:clear', kind: 'point', field: 'category', value: 'Formal' })).toBe('category = Formal');
    expect(commitValueWords({ viewId: 'selections:clear', kind: 'point', value: 'Formal' })).toBe('Formal');
  });
});

describe('with the host\'s labels, each selection names the chart it was cleared on', () => {
  const twoOnOneColumn = { viewId: 'selections:clear', kind: 'point', field: '*', value: null, clears: [{ viewId: 'sales', kind: 'point', field: 'category' }, { viewId: 'stock', kind: 'point', field: 'category' }, entry('region')] } as const;
  it('two views on one column read apart; a view the host did not label reads as before', () => {
    const labels = { sales: 'Sales by category', stock: 'Stock by category' };
    expect(commitWords(twoOnOneColumn, say, { labels })).toBe('cleared 3 selections: category on "Sales by category", category on "Stock by category", region');
    expect(actSentence({ kind: 'clear', viewId: 'selections:clear', field: '*', value: null, clears: twoOnOneColumn.clears, by: 'user', computedBy: 'user' } as never, { labels, listed: 1 }))
      .toBe('user: cleared 3 selections: category on "Sales by category", and 2 more');
    expect(commitWords(twoOnOneColumn)).toBe('cleared 3 selections: category, category, region');
  });

  it('a label is a name: quoted, cut and closed in its isolate like every other label', () => {
    const said = commitWords(twoOnOneColumn, say, { labels: { sales: 'מכירות' } });
    expect(said).toBe('cleared 3 selections: category on "\u2068מכירות\u2069", category, region');
  });
});
