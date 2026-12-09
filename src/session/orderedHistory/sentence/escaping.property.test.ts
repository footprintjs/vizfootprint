/**
 * TEXT FROM OUTSIDE PASSES THE CALLER'S STRATEGY EXACTLY ONCE — generated.
 *
 * A host that shows the words in HTML hands `commitWords` its own escaper.
 * Every piece of text the words take from outside — a value, a column name, a
 * label, a link's ends, a formula, a receipt's names and values, the columns a
 * tree reads, an analysis id — must reach the page through it, once: never raw
 * (an injected `<script>`), never twice (`&amp;lt;`). The oracle is the escaper's
 * own alphabet: after escaping, no `<`, `>` or bare `&` can remain, and no
 * escape can be escaped again (no input holds an entity itself, so `&amp;lt;`
 * can only come from escaping twice). A marking strategy checks "once" directly: every
 * mark opens and closes, and none nests.
 */
import { describe, expect, it } from 'vitest';
import { commitValueWords, commitWords, type CommitWordsInput } from './commitWords.js';
import { actSentence, type ActToSay } from './actSentence.js';

const html = (text: string): string => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const marked = (text: string): string => `⟦${text}⟧`;

/** A seeded source of numbers (mulberry32). */
function random(seed: number) {
  let t = seed;
  const next = (): number => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
  return { next, pick };
}

const NASTY = ['<b>B</b>', 'a & b', '"quoted"', '<script>x</script>', `${'w'.repeat(58)}<&>"`, 'R&D <one>'];
const VIEWS = ['bar', 'scatter', 'net~edges', '<v>'];

/** A commit of every clause kind and every namespace an act of the ordered history lands under, its outside text drawn from {@link NASTY}. */
function commitOf(r: ReturnType<typeof random>): CommitWordsInput {
  const t = () => r.pick(NASTY);
  const view = r.pick(VIEWS);
  const receipt = { [t()]: t(), nested: { [t()]: [t(), 1, null] } };
  const shapes: (() => CommitWordsInput)[] = [
    () => ({ viewId: view, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: view, kind: 'point', field: t(), value: null }),
    () => ({ viewId: view, kind: 'interval', field: t(), value: [t(), { exclusive: t() }] }),
    () => ({ viewId: view, kind: 'match', field: t(), value: { values: [t(), t(), t(), t(), t(), t(), t()], exclude: r.next() < 0.5 } }),
    () => ({ viewId: view, kind: 'cell', field: 'pair', fields: [t(), t()], value: [[1, 2], t()] }),
    () => ({ viewId: view, kind: 'neighbourhood', field: 'pair', fields: [t(), t()], value: { seed: t(), derivation: 'ego', hops: 1, ids: [t(), t()] } }),
    () => ({ viewId: `link:${t()}`, kind: 'point', field: 'edge', value: { source: r.pick(VIEWS), kind: t(), target: r.pick(VIEWS), response: t() } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'formula', name: t(), expression: t() } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'derive', name: t(), column: { ops: 1, kind: 'row', expr: { op: 'add', args: [{ col: t() }, { col: t() }] } }, receipt } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'keyedColumn', name: t(), table: 'data', values: [], receipt } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: 'pValue', value: { id: t(), table: 'data', p: 0.1 } }),
    () => ({ viewId: `encoding:${view}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: `prose:${view}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: `annotation:${t()}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: 'layout:dashboard', kind: 'point', field: t(), value: t() }),
  ];
  return r.pick(shapes)();
}

const optionsOf = (r: ReturnType<typeof random>): unknown => r.pick([
  undefined,
  { labels: Object.fromEntries(VIEWS.map((view) => [view, r.pick(NASTY)])) },
  { labels: { net: r.pick(NASTY), bar: r.pick(NASTY) }, listed: r.pick([1, 3, Infinity]) },
]);

describe('every piece of outside text passes the caller’s strategy exactly once', () => {
  it('an HTML escaper: no raw <, > or bare & reaches the words, and nothing is escaped twice', () => {
    const r = random(20261209);
    for (let i = 0; i < 5000; i++) {
      const commit = commitOf(r);
      const options = optionsOf(r) as never;
      for (const words of [commitWords(commit, html, options), commitValueWords(commit, html, options)]) {
        expect(words).not.toMatch(/[<>]/);
        expect(words).not.toMatch(/&(?!amp;|lt;|gt;|quot;)/);
        expect(words).not.toMatch(/&amp;(amp|lt|gt|quot);/);
      }
    }
  });

  it('a marking strategy: every mark opens and closes, and none nests', () => {
    const r = random(7);
    for (let i = 0; i < 5000; i++) {
      const commit = commitOf(r);
      const words = commitWords(commit, marked, optionsOf(r) as never);
      let depth = 0;
      for (const char of words) {
        if (char === '⟦') depth++;
        if (char === '⟧') depth--;
        expect(depth === 0 || depth === 1).toBe(true);
      }
      expect(depth).toBe(0);
    }
  });

  it('a label, a link end and a long text, through an escaper and the cut', () => {
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 'f', value: '<i>' }, html, { labels: { bar: '<script>x</script>' } }))
      .toBe('f = &lt;i&gt; on "&lt;script&gt;x&lt;/script&gt;"');
    expect(commitWords({ viewId: 'link:e', kind: 'point', field: 'edge', value: { source: 'a', kind: 'select', target: 'b', response: 'filter' } }, html, { labels: { a: '<b>B</b>' } }))
      .toBe('"&lt;b&gt;B&lt;/b&gt;" select → b: filter');
    // a value the chip said before reads whole, escaped
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 'f', value: '<'.repeat(70) }, html)).toBe(`f = ${'&lt;'.repeat(70)}`);
    // new text is cut: the cut note is the library's words, after the escaped part, never escaped itself
    const formula = { id: 'r', table: 'data', def: { builtin: 'formula', name: 'r', expression: '<'.repeat(70) } };
    expect(commitWords({ viewId: 'analysis:r', kind: 'point', field: '__analysis__', value: formula }, html))
      .toBe(`added column r = ${'&lt;'.repeat(60)} (the first 60 of 70 characters)`);
  });

  it('the sentence (its own strategy) quotes a label as every name: escaped, cut, its length said', () => {
    const act: ActToSay = { kind: 'select', by: 'user', viewId: 'bar', field: 'f', value: 'v' };
    expect(actSentence(act, { labels: { bar: 'a "b"\n' } })).toBe('user: f = v on "a \\"b\\"\\n"');
    expect(actSentence(act, { labels: { bar: 'L'.repeat(65) } })).toBe(`user: f = v on "${'L'.repeat(60)}" (the first 60 of 65 characters)`);
  });
});

describe('one bound for the new text, on both doors; the text the chip said before reads whole', () => {
  it('the chip cuts an added column\'s name and formula as the sentence does, and keeps a long value and field whole', () => {
    const long = 'c'.repeat(10_000);
    const value = { id: 'rate', table: 'data', def: { builtin: 'formula', name: long, expression: long } };
    const cut = `${'c'.repeat(60)} (the first 60 of 10000 characters)`;
    const chip = commitWords({ viewId: 'analysis:rate', kind: 'point', field: '__analysis__', value });
    expect(chip).toBe(`added column ${cut} = ${cut}`);
    expect(actSentence({ kind: 'analyze', by: 'user', viewId: 'analysis:rate', field: '__analysis__', value })).toBe(`user: ${chip}`);
    expect(commitWords({ viewId: 'bar', kind: 'point', field: long, value: long })).toBe(`${long} = ${long}`);
    expect(actSentence({ kind: 'select', by: 'user', viewId: 'bar', field: long, value: long })).toBe(`user: ${cut} = ${cut}`);
  });
});
