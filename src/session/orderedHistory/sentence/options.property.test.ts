/**
 * A VIEW'S LABEL AND A LIST'S CUT, GENERATED — random acts of every kind the
 * ordered history records, each said with and without the options, against an
 * oracle written here and not read off the words' own code:
 *
 * - a label names the chart an act was made on, once, quoted; every other word
 *   of the sentence is the unlabelled one. A link edge says its two views by
 *   their labels in place of their ids. An act that was made on no chart (a
 *   move, a path act, an analysis, a note, the layout) reads as it did.
 * - a list of n values names the first k and says the exact n − k; its polarity
 *   ("in" / "not in") never moves.
 * - the steps of one request say each step exactly as `actWords` says it.
 */
import { describe, expect, it } from 'vitest';
import { ORDERED_ACT_KINDS } from '../journal.js';
import { quoted } from '../../../prose/quoted.js';
import { actSentence, actWords, groupedSentences, whoWords, type ActToSay } from './actSentence.js';
import { commitValueWords, commitWords } from './commitWords.js';

/** A seeded source of numbers (mulberry32). */
function random(seed: number) {
  let t = seed;
  const next = (): number => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const int = (below: number): number => Math.floor(next() * below);
  const pick = <T,>(items: readonly T[]): T => items[int(items.length)]!;
  return { next, int, pick };
}

const CHARTS = ['bar', 'scatter', 'net~nodes', 'line 2', 'map'];
const FIELDS = ['category', 'price', 'day', 'x', 'title'];
const WHO = ['user', 'agent', 'system', 'unknown'];

/** One well-formed act of `kind`, its parts drawn at random. */
function actOf(kind: string, r: ReturnType<typeof random>): ActToSay {
  const by = r.pick(WHO);
  const base = { kind, by, computedBy: r.next() < 0.8 ? by : 'system' };
  const chart = r.pick(CHARTS);
  const field = r.pick(FIELDS);
  const omitted = r.next() < 0.15 ? { omitted: { value: r.pick(['too-large', 'unsupported-value']) } } : {};
  const values = (n: number) => Array.from({ length: n }, (_, i) => (r.next() < 0.5 ? `v${String(i)}` : i));
  switch (kind) {
    case 'select': {
      const shape = r.int(4);
      if (shape === 0) return { ...base, viewId: chart, field, value: r.pick(['Formal', 3, true, null]), ...omitted };
      if (shape === 1) return { ...base, viewId: chart, field, value: { values: values(r.int(12)), exclude: r.next() < 0.5 }, ...omitted };
      if (shape === 2) return { ...base, viewId: chart, field: 'price × category', fields: ['price', 'category'], value: [[r.int(50), 50 + r.int(50)], 'Formal'] };
      return { ...base, viewId: chart, field: 'source ↔ target', fields: ['source', 'target'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b'] } };
    }
    case 'filter': return { ...base, viewId: chart, field, value: [r.int(10), 10 + r.int(10)], ...omitted };
    case 'clear': return r.next() < 0.5 ? { ...base, viewId: chart, field, value: null } : { ...base, viewId: chart, field: 'p × q', fields: ['p', 'q'], value: null };
    case 'reencode': return { ...base, viewId: `encoding:${chart}`, field: 'x', value: r.pick(FIELDS) };
    case 'describe': return { ...base, viewId: `prose:${chart}`, field: 'title', value: r.pick(['Prices', null]) };
    case 'annotate': return { ...base, viewId: 'annotation:c1', field: 'c1', value: 'look here' };
    case 'analyze': return { ...base, viewId: 'analysis:rate', field: '__analysis__', value: { id: 'rate', table: 'data' }, ...omitted };
    case 'link': {
      const source = r.pick(CHARTS);
      const target = r.pick(CHARTS.filter((c) => c !== source));
      return { ...base, viewId: `link:${source}:point→${target}`, field: 'edge', value: { source, kind: 'point', target, response: 'filter' } };
    }
    case 'navigate': return { ...base, viewId: 'layout:dashboard', field: 'preset', value: 'grid' };
    case 'commit': return { ...base, viewId: 'chart:x', field: '__chart__', value: 'spec' };
    case 'seek': case 'fork': return { ...base, to: 's2' };
    case 'switch-path': case 'new-path': return { ...base, name: 'main', to: 's2' };
    case 'rename-path': return { ...base, from: 'a', name: 'b' };
    case 'archive': case 'restore': return { ...base, name: 'old' };
    case 'discard': return { ...base, name: 'main', to: 's2', kept: 'rest' };
    case 'bookmark': return { ...base, op: 'create', bookmark: 'b1', name: 'Big week' };
    default: return { ...base, op: 'seek', code: 'no-such-target', target: 's9' };
  }
}

/** The chart an act was made on, read off its view id by this test's own reading of the namespaces. */
function chartOf(act: ActToSay): string | undefined {
  if (typeof act.viewId !== 'string') return undefined;
  for (const prefix of ['encoding:', 'prose:']) if (act.viewId.startsWith(prefix)) return act.viewId.slice(prefix.length);
  return /^(annotation|analysis|link|layout|chart|bookmark):/.test(act.viewId) ? undefined : act.viewId;
}

/** A label no other part of a sentence holds: a marker, then text that must be escaped or cut. */
const labelFor = (i: number, r: ReturnType<typeof random>): string =>
  `Chart ⟨${String(i)}⟩${r.pick(['', ' of "prices"', ' by region\n', ` ${'w'.repeat(70)}`])}`;

const NOTES = [' (its value is not shown: too large to deliver)', ' (its value is not shown: a kind of value this reader does not carry)'];
const occurrences = (text: string, part: string): number => text.split(part).length - 1;

describe('a view’s label, over random acts of every kind', () => {
  it('names the chart once, quoted, and leaves every other word as the unlabelled sentence says it', () => {
    const r = random(20261209);
    let labelled = 0;
    for (let i = 0; i < 4000; i++) {
      const act = actOf(ORDERED_ACT_KINDS[i % ORDERED_ACT_KINDS.length]!, r);
      const label = labelFor(i, r);
      const chart = chartOf(act);
      const plain = actSentence(act);
      const link = act.kind === 'link' ? act.value as { source: string; target: string } : undefined;
      const labels: Record<string, string> = {};
      if (chart !== undefined) labels[chart] = label;
      if (link !== undefined) labels[link.source] = label;
      // labels for every other chart too: only the act's own may show
      for (const other of CHARTS) if (other !== chart && other !== link?.source) labels[other] = `Other ⟨${other}⟩`;
      const said = actSentence(act, { labels });
      const name = quoted(label);
      if (link !== undefined) {
        const target = quoted(labels[link.target]!);
        expect(said).toBe(plain.replace(`: ${link.source} point → ${link.target}:`, `: ${name} point → ${target}:`));
      } else if (chart !== undefined) {
        const note = NOTES.find((n) => plain.endsWith(n)) ?? '';
        expect(said).toBe(`${plain.slice(0, plain.length - note.length)} on ${name}${note}`);
      } else {
        expect(said).toBe(plain);
        continue;
      }
      labelled++;
      expect(occurrences(said, name)).toBe(1);
      if (link === undefined) expect(said).not.toContain('Other ⟨');
      // bounded: a label is cut at 60 characters, with its length said
      if (label.length > 60) expect(said).toContain(`(the first 60 of ${String(label.length)} characters)`);
    }
    expect(labelled).toBeGreaterThan(1000); // six of the twenty kinds are made on a chart: 1,200 today
  });

  it('a layer address takes its own label, else the label of the view it belongs to', () => {
    const act: ActToSay = { kind: 'select', by: 'user', viewId: 'net~edges', field: 'source', value: 'a' };
    expect(actSentence(act, { labels: { net: 'Network' } })).toBe('user: source = a on "Network"');
    expect(actSentence(act, { labels: { net: 'Network', 'net~edges': 'Links' } })).toBe('user: source = a on "Links"');
    expect(actSentence(act, { labels: { edges: 'Edges' } })).toBe('user: source = a');
    expect(actSentence({ ...act, viewId: 'encoding:net~nodes', field: 'size', value: 'degree' }, { labels: { net: 'Network' } })).toBe('user: size = degree on "Network"');
  });

  it('a label that is empty or not text, or labels that are not a record, are no label', () => {
    const act: ActToSay = { kind: 'select', by: 'user', viewId: 'bar', field: 'category', value: 'Formal' };
    for (const labels of [{ bar: '' }, { bar: 7 }, { bar: null }, ['bar'], 'bar', null, 5]) {
      expect(actSentence(act, { labels } as never)).toBe('user: category = Formal');
    }
    expect(actSentence(act, { labels: Object.create({ bar: 'Inherited' }) as never })).toBe('user: category = Formal');
    expect(actSentence(act, { labels: { bar: 'Bar' } })).toBe('user: category = Formal on "Bar"');
  });
});

describe('a long list, over random matches', () => {
  it('names the first k values and the exact count of the rest; "not in" stays "not in"', () => {
    const r = random(7);
    for (let i = 0; i < 3000; i++) {
      const n = r.int(40);
      const values = Array.from({ length: n }, (_, j) => (r.next() < 0.5 ? `v${String(j)}` : j));
      const exclude = r.next() < 0.5;
      const asked = r.pick<number | undefined>([undefined, 1, 2, 3, 5, 8, 13, Infinity]);
      const k = asked ?? 5;
      const act: ActToSay = { kind: 'select', by: 'user', viewId: 'bar', field: 'category', value: { values, exclude } };
      const options = asked === undefined ? undefined : { listed: asked };
      const shown = values.slice(0, k).map(String);
      const list = n > k ? `${shown.join(', ')}, and ${String(n - k)} more` : shown.join(', ');
      const expected = `category ${exclude ? 'not in' : 'in'} {${list}}`;
      expect(actWords(act, options)).toBe(expected);
      expect(commitWords({ viewId: 'bar', kind: 'match', field: 'category', value: { values, exclude } }, undefined, options)).toBe(expected);
      expect(commitValueWords({ kind: 'match', value: { values, exclude } }, undefined, options)).toBe(expected.slice('category '.length));
    }
  });

  it('a cut that is not a whole number of at least 1 is the default', () => {
    const act: ActToSay = { kind: 'select', field: 'c', value: { values: [1, 2, 3, 4, 5, 6, 7] } };
    for (const listed of [0, -1, 2.5, Number.NaN, '3', null]) expect(actWords(act, { listed } as never)).toBe('c in {1, 2, 3, 4, 5, and 2 more}');
  });
});

describe('one owner of the words', () => {
  it('the steps of one request say each step exactly as actWords says it, with the same options', () => {
    const r = random(99);
    for (let i = 0; i < 600; i++) {
      const by = r.pick(WHO);
      const steps = Array.from({ length: 1 + r.int(4) }, () => ({ ...actOf(r.pick(['select', 'filter', 'reencode', 'link']), r), by, computedBy: by, correlationId: 'turn' }));
      const options = { labels: Object.fromEntries(CHARTS.map((chart) => [chart, `Label of ${chart}`])), listed: 1 + r.int(6) };
      const expected = steps.length === 1 ? actSentence(steps[0]!, options) : `${whoWords(steps[0]!)}: ${String(steps.length)} acts together: ${steps.map((step) => actWords(step, options)).join('; ')}`;
      expect(groupedSentences(steps, options)).toEqual([expected]);
    }
  });
});
