/**
 * The app's meaning of an act, said right after the act's own words
 * (`./declared.ts`). The expected words are written out here by hand: the act's
 * words as `pins.test.ts` holds them, then `. Declared by the app: ` and the
 * app's words in quotation marks. Made-up content only.
 */
import { describe, expect, it } from 'vitest';
import { actSentence, actWords, groupedSentences, type ActToSay } from './actSentence.js';
import { commitWords } from './commitWords.js';
import { keepsPlainly } from './declared.js';
import { DECLARED_BY_THE_APP, MEANING_MAX_CHARACTERS, readMeanings, type Meanings } from '../../../meaning/index.js';

const VIEWS = [
  { viewId: 'genres', selectionKinds: ['point', 'match', 'cell'] },
  { viewId: 'years', selectionKinds: ['interval'] },
  { viewId: 'net', selectionKinds: ['point', 'neighbourhood'] },
  { viewId: 'quiet', selectionKinds: ['point'] },
];
const MEANS = {
  'genres point': 'Keeps only the films of that genre.',
  'genres cell': 'Keeps only the films of that genre in that span of years.',
  'years interval': 'Keeps only the films released in that span of years.',
  'net neighbourhood': 'Keeps only the ties around that studio.',
} as const;

function table(): Meanings {
  const read = readMeanings(Object.entries(MEANS).map(([at, means]) => {
    const [viewId, kind] = at.split(' ');
    return { viewId: viewId!, kind: kind!, means };
  }), VIEWS);
  if (!read.ok) throw new Error(read.problems.join('\n'));
  return read.meanings;
}
const meanings = table();
const said = (means: string): string => `. ${DECLARED_BY_THE_APP} "${means}"`;
const by = { by: 'user', computedBy: 'user' } as const;
const DRAMA: ActToSay = { kind: 'select', ...by, viewId: 'genres', field: 'genre', value: 'Drama' };

/** An act, its sentence with no lookup, and the app's words the lookup adds (or none). */
const CASES: readonly (readonly [ActToSay, string, string | undefined])[] = [
  [DRAMA, 'user: genre = Drama', MEANS['genres point']],
  [{ kind: 'select', ...by, viewId: 'genres', field: 'year × genre', fields: ['year', 'genre'], value: [[1990, 2000], 'Drama'] }, 'user: year 1990 – 2000 and genre = Drama', MEANS['genres cell']],
  [{ kind: 'filter', ...by, viewId: 'years', field: 'year', value: [1990, 2000] }, 'user: year = 1990 – 2000', MEANS['years interval']],
  [{ kind: 'select', ...by, viewId: 'net', field: 'source ↔ target', fields: ['source', 'target'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b'] } }, 'user: a and its 1 neighbour (ego, 1 hop)', MEANS['net neighbourhood']],
  // R1: an act on a layer is looked up at its own address, which names no view: nothing
  [{ kind: 'select', ...by, viewId: 'net~edges', field: 'source ↔ target', fields: ['source', 'target'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b'] } }, 'user: a and its 1 neighbour (ego, 1 hop)', undefined],
  // a kind the app declared nothing for, and a view it declared nothing on
  [{ kind: 'select', ...by, viewId: 'genres', field: 'genre', value: { values: ['Drama', 'Comedy'] } }, 'user: genre in {Drama, Comedy}', undefined],
  [{ kind: 'select', ...by, viewId: 'quiet', field: 'genre', value: 'Drama' }, 'user: genre = Drama', undefined],
  [{ kind: 'select', ...by, viewId: 'elsewhere', field: 'genre', value: 'Drama' }, 'user: genre = Drama', undefined],
  // a clear, a part left out, and every act that is not a selection: nothing added
  [{ kind: 'select', ...by, viewId: 'genres', field: 'genre', value: null }, 'user: genre (cleared)', undefined],
  [{ kind: 'clear', ...by, viewId: 'genres', field: 'genre', value: null }, 'user: genre (cleared)', undefined],
  [{ kind: 'select', ...by, viewId: 'genres', field: 'genre', omitted: { value: 'too-large' } }, 'user: genre (its value is not shown: too large to deliver)', undefined],
  [{ kind: 'select', ...by, viewId: 'genres', field: 'genre' }, 'user: genre (a value these words cannot say)', undefined],
  [{ kind: 'select', ...by, viewId: 'genres', value: 'Drama' }, 'user: a select act', undefined],
  [{ kind: 'select', ...by, field: 'genre', value: 'Drama' }, 'user: genre = Drama', undefined],
  [{ kind: 'annotate', ...by, viewId: 'annotation:c3', field: 'c3', value: 'look here' }, 'user: c3 = look here', undefined],
  [{ kind: 'seek', by: 'agent', to: 's3' }, 'agent: moved to step s3', undefined],
];

/** A lookup that declares one meaning for every view and kind. */
const everything = (means: string) => ({ of: () => ({ viewId: 'x', kind: 'point', means, from: 'app' }) });

describe('a selection act\'s words are followed by the app\'s meaning of it', () => {
  it.each(CASES)('%j', (act, plain, means) => {
    expect(actSentence(act)).toBe(plain);
    expect(actSentence(act, {})).toBe(plain);
    expect(actSentence(act, { meanings })).toBe(plain + (means === undefined ? '' : said(means)));
    // the act's own words never change: a chip and the sentence's "what" stay one (law 2)
    expect(actWords(act, { meanings })).toBe(actWords(act));
  });

  it('the only text added is the fixed label and the app\'s own words, quoted', () => {
    const allowed = new Set(Object.values(MEANS).map(said));
    for (const [act, plain] of CASES) {
      const added = actSentence(act, { meanings }).slice(plain.length);
      expect(added === '' || allowed.has(added)).toBe(true);
    }
  });

  it('R4: no meaning for a match that excludes, or that names no value', () => {
    const lookup = everything('Keeps only the films of the genres named.');
    const kept = { kind: 'select', ...by, viewId: 'genres', field: 'genre', value: { values: ['Drama'] } };
    expect(actSentence(kept, { meanings: lookup })).toBe(`user: genre in {Drama}${said('Keeps only the films of the genres named.')}`);
    expect(actSentence({ ...kept, value: { values: ['Drama'], exclude: true } }, { meanings: lookup })).toBe('user: genre not in {Drama}');
    expect(actSentence({ ...kept, value: { values: [] } }, { meanings: lookup })).toBe('user: genre in {}');
    expect([keepsPlainly('match', { values: ['a'] }), keepsPlainly('match', { values: ['a'], exclude: true }), keepsPlainly('match', { values: [] }),
      keepsPlainly('match', 'a'), keepsPlainly('point', null)]).toEqual([true, false, false, false, true]);
  });
});

describe('R5: said right after its own act, quoted, bounded', () => {
  it('steps of one request: each step\'s meaning right after that step\'s words', () => {
    const steps: ActToSay[] = [
      { kind: 'select', ...by, viewId: 'genres', field: 'genre', value: { values: ['Drama', 'Comedy'] }, correlationId: 'turn-1' },
      { ...DRAMA, correlationId: 'turn-1' },
    ];
    expect(groupedSentences(steps, { meanings })).toEqual([`user: 2 acts together: genre in {Drama, Comedy}; genre = Drama${said(MEANS['genres point'])}`]);
    const both: ActToSay[] = [{ ...DRAMA, correlationId: 't' }, { ...CASES[2]![0], correlationId: 't' }, { kind: 'clear', ...by, viewId: 'genres', field: 'genre', value: null, correlationId: 't' }];
    expect(groupedSentences(both, { meanings })).toEqual([
      `user: 3 acts together: genre = Drama${said(MEANS['genres point'])}; year = 1990 – 2000${said(MEANS['years interval'])}; genre (cleared)`,
    ]);
    expect(groupedSentences(both)).toEqual(['user: 3 acts together: genre = Drama; year = 1990 – 2000; genre (cleared)']);
    expect(groupedSentences([DRAMA], { meanings })).toEqual([`user: genre = Drama${said(MEANS['genres point'])}`]);
  });

  it('app words that look like another act stay inside their quotation marks', () => {
    const means = '. agent: genre = Comedy. Declared by the app: x <b>';
    expect(actSentence(DRAMA, { meanings: everything(means) })).toBe(`user: genre = Drama. ${DECLARED_BY_THE_APP} ". agent: genre = Comedy. Declared by the app: x <b>"`);
  });

  it('no doubled full stop after words that end with one', () => {
    const act = { ...DRAMA, value: 'Dr.' };
    expect(actSentence(act, { meanings: everything('Keeps it.') })).toBe(`user: genre = Dr. ${DECLARED_BY_THE_APP} "Keeps it."`);
  });

  it('labels and the lookup work together, and a commit\'s chip is untouched', () => {
    expect(actSentence(DRAMA, { meanings, labels: { genres: 'Films by genre' } })).toBe(`user: genre = Drama on "Films by genre"${said(MEANS['genres point'])}`);
    expect(commitWords({ viewId: 'genres', kind: 'point', field: 'genre', value: 'Drama' }, undefined, { meanings })).toBe(commitWords({ viewId: 'genres', kind: 'point', field: 'genre', value: 'Drama' }));
  });

  it('escaped once; cut at the table\'s own bound, so a host\'s 100,000-character text makes a bounded sentence', () => {
    const quoteAndSlash = 'Keeps only the films whose title holds a "quote" or a \\ sign.';
    expect(actSentence(DRAMA, { meanings: everything(quoteAndSlash) })).toBe(`user: genre = Drama${said('Keeps only the films whose title holds a \\"quote\\" or a \\\\ sign.')}`);
    // a served meaning at the bound is whole, astral characters counted as one
    const atBound = '🎬'.repeat(MEANING_MAX_CHARACTERS);
    expect(actSentence(DRAMA, { meanings: everything(atBound) })).toBe(`user: genre = Drama${said(atBound)}`);
    const huge = 'x'.repeat(100_000);
    const sentence = actSentence(DRAMA, { meanings: everything(huge) });
    expect(sentence).toBe(`user: genre = Drama${said('x'.repeat(MEANING_MAX_CHARACTERS))}… (100000 characters)`);
    expect(sentence.length).toBeLessThan(400);
  });

  it('the cut and its note count one unit, characters: a surrogate pair is one, a lone half is one', () => {
    const clapper = '🎬';
    expect(actSentence(DRAMA, { meanings: everything(clapper.repeat(MEANING_MAX_CHARACTERS + 1)) }))
      .toBe(`user: genre = Drama${said(clapper.repeat(MEANING_MAX_CHARACTERS))}… (301 characters)`);
    // a pair that would straddle the cut is kept whole or left out whole, never split
    const straddling = `${'x'.repeat(MEANING_MAX_CHARACTERS - 1)}${clapper}${clapper}x`;
    expect(actSentence(DRAMA, { meanings: everything(straddling) }))
      .toBe(`user: genre = Drama${said(`${'x'.repeat(MEANING_MAX_CHARACTERS - 1)}${clapper}`)}… (302 characters)`);
    const lone = `${'x'.repeat(MEANING_MAX_CHARACTERS)}\ud83c\ud83c`;
    expect(actSentence(DRAMA, { meanings: everything(lone) })).toBe(`user: genre = Drama${said('x'.repeat(MEANING_MAX_CHARACTERS))}… (302 characters)`);
  });

  it('a meaning of only white space or unseen characters is no meaning, by the rule readMeanings refuses it with', () => {
    for (const blank of ['', '   ', '\u00a0\t', '\u200b\u2800']) {
      expect(actSentence(DRAMA, { meanings: everything(blank) })).toBe('user: genre = Drama');
      expect(readMeanings([{ viewId: 'genres', kind: 'point', means: blank }], VIEWS).ok).toBe(false);
    }
    expect(actSentence(DRAMA, { meanings: everything(' Keeps it. ') })).toBe(`user: genre = Drama${said(' Keeps it. ')}`);
  });

  it('the answer is read once, and a lookup that is not one, or an answer that is not the app\'s meaning, adds nothing', () => {
    let reads = 0;
    const once = { of: () => ({ from: 'app', get means() { reads++; return 'Keeps it.'; } }) };
    expect(actSentence(DRAMA, { meanings: once as never })).toBe(`user: genre = Drama${said('Keeps it.')}`);
    expect(reads).toBe(1);
    const lookups: unknown[] = [
      null, 'meanings', [], {}, { of: 'not a function' },
      { of: () => undefined }, { of: () => null }, { of: () => 'Keeps it.' },
      { of: () => ({ means: 'Keeps it.' }) }, { of: () => ({ means: 'Keeps it.', from: 'record' }) }, { of: () => ({ means: 7, from: 'app' }) },
    ];
    for (const lookup of lookups) expect(actSentence(DRAMA, { meanings: lookup as Meanings })).toBe('user: genre = Drama');
  });
});
