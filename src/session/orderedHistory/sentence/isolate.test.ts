/**
 * RIGHT-TO-LEFT TEXT IN THE WORDS STAYS WHOLE AND CLOSED — every piece of
 * outside text that holds a right-to-left letter or a direction control is set
 * apart in a first-strong isolate (`../../../name/isolate.ts`), after the
 * caller's strategy, so two Hebrew values in a list keep their order and a
 * value's own override ends with the value. A piece the sentence cuts is
 * closed before its cut note. The generated part's oracle is the isolate
 * grammar itself: isolates never close more than they opened and end closed,
 * and every embedding or override a value brings sits inside an isolate.
 */
import { describe, expect, it } from 'vitest';
import { actSentence } from './actSentence.js';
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

/** Isolates never close more than they opened and all end closed; every embedding or override sits inside one. */
function closed(words: string): boolean {
  let depth = 0;
  for (const character of words) {
    if (OPENS.has(character)) depth += 1;
    else if (character === PDI) {
      depth -= 1;
      if (depth < 0) return false;
    } else if (EMBEDS.has(character) && depth === 0) return false;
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
});
