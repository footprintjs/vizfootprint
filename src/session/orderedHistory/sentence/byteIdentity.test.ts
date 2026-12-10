/**
 * THE WORDS AS THE BRANCH POINT SAID THEM, FOR 600 GENERATED COMMITS — every
 * clause kind and namespace, plain, long, escaped and left-to-right non-Latin
 * text (`./wordsCorpus.coverage.helpers.ts`), said as a chip, as a chip with
 * the views' labels, as a value, and as an act's sentence with no options,
 * with labels and with a list cut at 3. The words were recorded from the
 * build this branch started from (`./byteIdentity.recorded.test.json`) and are held
 * byte for byte: closing right-to-left text in an isolate and saying an
 * analysis by the names it lands move none of them.
 */
import { describe, expect, it } from 'vitest';
import { actSentence } from './actSentence.js';
import { commitValueWords, commitWords } from './commitWords.js';
import { actOf } from './byteIdentity.act.coverage.helpers.js';
import { CORPUS_LABELS, CORPUS_SEED, CORPUS_SIZE, wordsCorpus } from './wordsCorpus.coverage.helpers.js';
import recorded from './byteIdentity.recorded.test.json' with { type: 'json' };

const corpus = wordsCorpus(CORPUS_SEED, CORPUS_SIZE);

describe('600 generated commits read as the branch point read them', () => {
  it('the corpus is the one the words were recorded from, and reaches every kind it draws', () => {
    expect(recorded).toHaveLength(CORPUS_SIZE);
    expect(new Set(corpus.map((c) => c.kind))).toEqual(new Set(['point', 'interval', 'match', 'cell', 'neighbourhood']));
    // the generator draws matches past the default cut of five, and acts past the sentence's cut of 60 characters
    expect(corpus.some((c) => c.kind === 'match' && (c.value as { values: unknown[] }).values.length > 5)).toBe(true);
    expect(recorded.some((row) => row[3]!.includes('(the first 60 of'))).toBe(true);
  });

  it.each(corpus.map((commit, i) => [i, commit] as const))('commit %i', (i, commit) => {
    const [chip, labelledChip, value, sentence, labelledSentence, cutAt3] = recorded[i]!;
    expect(commitWords(commit)).toBe(chip);
    expect(commitWords(commit, undefined, { labels: CORPUS_LABELS })).toBe(labelledChip);
    expect(commitValueWords(commit)).toBe(value);
    expect(actSentence(actOf(commit))).toBe(sentence);
    expect(actSentence(actOf(commit), { labels: CORPUS_LABELS })).toBe(labelledSentence);
    expect(actSentence(actOf(commit), { listed: 3 })).toBe(cutAt3);
  });
});
