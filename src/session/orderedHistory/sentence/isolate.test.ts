/**
 * RIGHT-TO-LEFT TEXT IN THE WORDS STAYS WHOLE AND CLOSED — every piece of
 * outside text that holds a right-to-left letter or a direction control is set
 * apart in a first-strong isolate (`../../../name/isolate.ts`), after the
 * caller's strategy, so two Hebrew values in a list keep their order and a
 * value's own override ends with the value. A piece the sentence cuts is
 * closed before its cut note. The generated part's oracle is the isolate
 * grammar itself: isolates never close more than they opened and end closed,
 * and every embedding or override, right-to-left letter and direction mark
 * sits inside an isolate, in every output: chips, values and sentences,
 * side acts, declines and the app's meanings included.
 */
import { describe, expect, it } from 'vitest';
import { actSentence, groupedSentences, type ActToSay } from './actSentence.js';
import { commitValueWords, commitWords, type CommitWordsInput } from './commitWords.js';

const FSI = '⁨';
const PDI = '⁩';
const RLO = '‮';
const shalom = 'שלום';
const olam = 'עולם';
const bdi = (text: string): string => `${FSI}${text}${PDI}`;

const match = (values: readonly unknown[], extra: Partial<CommitWordsInput> = {}): CommitWordsInput => ({ viewId: 'bar', kind: 'match', field: 'region', value: { values }, ...extra });

describe('a right-to-left value is isolated', () => {
  it('each value of a list on the chip and in the sentence: two Hebrew values keep their order', () => {
    expect(commitWords(match([shalom, olam, 'North']))).toBe(`region in {${bdi(shalom)}, ${bdi(olam)}, North}`);
    expect(actSentence({ kind: 'select', by: 'user', viewId: 'bar', field: 'region', value: { values: [shalom, olam] } })).toBe(`user: region in {${bdi(shalom)}, ${bdi(olam)}}`);
  });

  it('a column, a point value, a range end and a view label', () => {
    expect(commitWords({ viewId: 'bar', kind: 'point', field: olam, value: shalom }, undefined, { labels: { bar: 'מכירות' } }))
      .toBe(`${bdi(olam)} = ${bdi(shalom)} on "${bdi('מכירות')}"`);
    expect(commitValueWords({ kind: 'interval', value: [olam, shalom] })).toBe(`${bdi(olam)} – ${bdi(shalom)} (compared as text)`);
  });

  it('an override on the chip is closed with its value, so the words after it read the right way round', () => {
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 'f', value: `${RLO}abc` }, undefined, { labels: { bar: 'Sales' } }))
      .toBe(`f = ${bdi(`${RLO}abc`)} on "Sales"`);
    // a closing mark the value brings that closes nothing of its own is dropped, so it cannot close the isolate early
    expect(commitValueWords({ kind: 'point', value: `${PDI}${RLO}x` })).toBe(bdi(`${RLO}x`));
  });

  it('the sentence escapes a direction control, so only a right-to-left letter is isolated there', () => {
    expect(actSentence({ kind: 'select', by: 'user', viewId: 'bar', field: 'f', value: `${RLO}abc` })).toBe('user: f = \\u202eabc');
  });

  it('a long right-to-left value in the sentence is cut by the one bound and closed before its note', () => {
    const long = 'ש'.repeat(70);
    expect(actSentence({ kind: 'select', by: 'user', viewId: 'bar', field: 'f', value: long })).toBe(`user: f = ${bdi('ש'.repeat(60))} (the first 60 of 70 characters)`);
    // the chip reads a value whole, as it always did, and closes it
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 'f', value: long })).toBe(`f = ${bdi(long)}`);
  });

  it('a long list of right-to-left values is cut and every value named is closed', () => {
    const values = Array.from({ length: 14 }, (_, i) => `${shalom}${i}`);
    expect(commitWords(match(values))).toBe(`region in {${values.slice(0, 5).map(bdi).join(', ')}, and 9 more}`);
  });

  it('text with no right-to-left letter and no direction control is said as it was', () => {
    expect(commitWords(match(['North', 'Ünïcødé', '日本']))).toBe('region in {North, Ünïcødé, 日本}');
  });
});

describe('a side act\'s names, ids, a decline\'s reason and the app\'s meaning are closed too', () => {
  const user = { by: 'user' } as const;

  it('a path\'s and a bookmark\'s names, inside their quotation marks', () => {
    expect(actSentence({ kind: 'bookmark', ...user, op: 'create', name: 'סימניה' })).toBe(`user: bookmarked "${bdi('סימניה')}"`);
    expect(actSentence({ kind: 'rename-path', ...user, from: 'אב', name: 'גד' })).toBe(`user: renamed path "${bdi('אב')}" to "${bdi('גד')}"`);
    expect(actSentence({ kind: 'switch-path', ...user, name: 'ענף 2', to: 's3' })).toBe(`user: switched to path "${bdi('ענף 2')}" at step s3`);
    // a long name is cut and closed before its note; a name that is not text reads as before
    expect(actSentence({ kind: 'archive', ...user, name: 'ש'.repeat(70) })).toBe(`user: archived path "${bdi('ש'.repeat(60))}" (the first 60 of 70 characters)`);
    expect(actSentence({ kind: 'archive', ...user })).toBe('user: archived path none');
  });

  it('a step id and a refusal\'s parts', () => {
    expect(actSentence({ kind: 'seek', ...user, to: 'צעד' })).toBe(`user: moved to step ${bdi('צעד')}`);
    expect(actSentence({ kind: 'refused', ...user, op: 'seek', code: 'no-such-target', target: 'יעד' })).toBe(`user: was refused: seek (no-such-target) on ${bdi('יעד')}`);
  });

  it('a decline\'s reason and the app\'s meaning, inside their quotation marks', () => {
    expect(actSentence({ kind: 'refused', by: 'agent', declinedBy: 'user', op: 'select', target: 'bar', reason: 'לא זה' }))
      .toBe(`agent: was declined by user: select on bar, because "${bdi('לא זה')}"`);
    const meanings = { of: () => ({ viewId: 'bar', kind: 'point', means: 'שומר רק את הצפון', from: 'app' }) };
    expect(actSentence({ kind: 'select', ...user, viewId: 'bar', field: 'region', value: 'North' }, { meanings })).toContain(`"${bdi('שומר רק את הצפון')}"`);
  });
});

/** A seeded source of numbers (mulberry32). */
function random(seed: number) {
  let t = seed;
  return (): number => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const PIECES = ['a', 'North', ' ', ',', '1', shalom, 'م', RLO, '‫', '‬', '⁦', '⁧', FSI, PDI, '‏'];
const OPENS = new Set(['⁦', '⁧', FSI]);
const EMBEDS = new Set(['‪', '‫', '‭', RLO]);

/** A right-to-left letter (the Hebrew and Arabic blocks and their presentation forms) or a mark that sets a direction (LRM, RLM, ALM): written out here, apart from the rule under test. */
const TURNS_HERE = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC\u200E\u200F\u061C]/u;

/**
 * Isolates never close more than they opened and all end closed; every
 * embedding or override, every right-to-left letter and every direction mark
 * sits inside one: no bare turn outside an isolate.
 */
function closed(words: string): boolean {
  let depth = 0;
  for (const character of words) {
    if (OPENS.has(character)) depth += 1;
    else if (character === PDI) {
      depth -= 1;
      if (depth < 0) return false;
    } else if ((EMBEDS.has(character) || TURNS_HERE.test(character)) && depth === 0) return false;
  }
  return depth === 0;
}

describe('generated: any mix of right-to-left letters and direction controls stays closed', () => {
  it('2,000 commits of every clause kind, on the chip and in the sentence', () => {
    const next = random(20261210);
    const text = (): string => Array.from({ length: 1 + Math.floor(next() * 8) }, () => PIECES[Math.floor(next() * PIECES.length)]!).join('');
    for (let i = 0; i < 2000; i++) {
      const shapes: CommitWordsInput[] = [
        { viewId: 'bar', kind: 'point', field: text(), value: text() },
        { viewId: 'bar', kind: 'match', field: text(), value: { values: Array.from({ length: Math.floor(next() * 9) }, text), exclude: next() < 0.5 } },
        { viewId: 'bar', kind: 'interval', field: text(), value: [text(), text()] },
        { viewId: 'h', kind: 'cell', field: 'p', fields: [text(), text()], value: [[1, 2], text()] },
        { viewId: `analysis:${text()}`, kind: 'point', field: '__analysis__', value: { id: 'x', table: 'data', def: { builtin: 'aggregate', name: text() } } },
      ];
      const commit = shapes[i % shapes.length]!;
      const labels = { bar: text(), h: text() };
      for (const words of [commitWords(commit), commitWords(commit, undefined, { labels }), commitValueWords(commit)]) expect(closed(words), JSON.stringify(words)).toBe(true);
      const sentence = actSentence({ kind: 'select', by: 'user', viewId: commit.viewId, field: commit.field, value: commit.value, ...(commit.fields ? { fields: commit.fields } : {}) }, { labels });
      expect(closed(sentence), JSON.stringify(sentence)).toBe(true);
    }
  });

  it('2,000 side acts, declines and meanings: every sentence, grouped or alone, holds no bare turn', () => {
    const next = random(20261211);
    const text = (): string => Array.from({ length: 1 + Math.floor(next() * 8) }, () => PIECES[Math.floor(next() * PIECES.length)]!).join('');
    for (let i = 0; i < 2000; i++) {
      const shapes: ActToSay[] = [
        { kind: 'seek', by: 'agent', to: text() },
        { kind: 'fork', by: 'user', to: text() },
        { kind: 'switch-path', by: 'user', name: text(), to: text() },
        { kind: 'new-path', by: 'user', name: text(), to: text() },
        { kind: 'rename-path', by: 'user', from: text(), name: text() },
        { kind: 'archive', by: 'system', name: text() },
        { kind: 'restore', by: 'user', name: text() },
        { kind: 'discard', by: 'user', name: text(), to: text(), kept: text() },
        { kind: 'bookmark', by: 'user', op: ['create', 'rename', 'describe', 'forget', 'other'][i % 5], bookmark: text(), name: text() },
        { kind: 'refused', by: 'agent', op: text(), code: text(), target: text() },
        { kind: 'refused', by: 'agent', declinedBy: 'user', op: text(), target: text(), reason: text(), ...(next() < 0.5 ? { what: text() } : {}) },
        { kind: 'select', by: 'user', viewId: 'bar', field: text(), value: text(), correlationId: 'g' },
        { kind: text(), by: 'user', viewId: 'bar', field: text(), value: text() },
      ];
      const act = shapes[i % shapes.length]!;
      const meanings = { of: () => ({ viewId: 'bar', kind: 'point', means: `${text()} ${'w'.repeat(Math.floor(next() * 400))}`, from: 'app' }) };
      for (const sentence of [actSentence(act), actSentence(act, { meanings, labels: { bar: text() } }), ...groupedSentences([act, { ...act }], { meanings })]) {
        expect(closed(sentence), JSON.stringify(sentence)).toBe(true);
      }
    }
  });
});
