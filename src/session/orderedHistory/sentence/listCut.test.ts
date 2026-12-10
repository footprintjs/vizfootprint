/**
 * A LONG LIST IS CUT, AND SAYS IT WAS CUT — the one list rule (`../../../prose/listed.ts`,
 * five names unless the host says otherwise, the rule agent replies use too),
 * at the edge, one over and far over. The count is exact, the polarity stays,
 * and the record keeps every value: only the words are cut.
 */
import { describe, expect, it } from 'vitest';
import { actSentence } from './actSentence.js';
import { commitWords, type CommitWordsInput } from './commitWords.js';

const values = (n: number): string[] => Array.from({ length: n }, (_, i) => `v${i + 1}`);
const match = (n: number, exclude = false): CommitWordsInput => ({ viewId: 'bar', kind: 'match', field: 'region', value: { values: values(n), exclude } });

describe('the cut at five', () => {
  it('five values: every one, no count', () => {
    expect(commitWords(match(5))).toBe('region in {v1, v2, v3, v4, v5}');
  });

  it('six values, one over: five and "and 1 more"', () => {
    expect(commitWords(match(6))).toBe('region in {v1, v2, v3, v4, v5, and 1 more}');
  });

  it('a thousand values, far over: five and the exact count of the rest; "not in" stays', () => {
    expect(commitWords(match(1000, true))).toBe('region not in {v1, v2, v3, v4, v5, and 995 more}');
    expect(actSentence({ kind: 'select', by: 'agent', viewId: 'bar', field: 'region', value: { values: values(1000) } }, { labels: { bar: 'Sales by month' } }))
      .toBe('agent: region in {v1, v2, v3, v4, v5, and 995 more} on "Sales by month"');
  });

  it('the words never change the record', () => {
    const commit = match(40);
    commitWords(commit);
    expect((commit.value as { values: string[] }).values).toHaveLength(40);
  });
});
