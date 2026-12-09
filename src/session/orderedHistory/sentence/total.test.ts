/**
 * EVERY EXPORTED FUNCTION OF THIS FOLDER IS TOTAL OVER JSON — generated, and
 * aimed where a fault hides.
 *
 * Plain random JSON almost never holds a real act: a fault behind a real kind
 * with one field missing is met a few times in twenty thousand. So this test
 * starts from a WELL-FORMED act of every kind the record's own list holds
 * (`ORDERED_ACT_KINDS`, a kind added there without a template here fails the
 * first test), and from a well-formed commit of every clause kind, and then
 * breaks each one on purpose:
 *
 * - every field, and every part inside a field (a match body's `values`, a
 *   cell's side, a walk's `ids`), in turn: dropped, set to `null`, or replaced
 *   with arbitrary JSON;
 * - every pair of fields: dropped, `null` or replaced, in every combination;
 * - and fully arbitrary JSON, for every argument, `undefined` included.
 *
 * What every answer must be: no throw; a non-empty string (or a list of them);
 * never the text `[object Object]`, `undefined` or `NaN` (a value the words did
 * not recognise is never printed); and "cleared" only for the record's own
 * clear shape — a `null` value on a one-column selection or a cell or walk.
 */
import { describe, expect, it } from 'vitest';
import { ANALYSIS_VIEW_PREFIX, ANNOTATION_VIEW_PREFIX, CHART_VIEW_PREFIX, ENCODING_VIEW_PREFIX, LAYOUT_VIEW_PREFIX, LINK_VIEW_PREFIX, PROSE_VIEW_PREFIX } from '../../../branches/fold.js';
import { ORDERED_ACT_KINDS } from '../journal.js';
import { actSentence, actWords, groupedSentences, whoWords, type ActToSay } from './actSentence.js';
import { analysisLaneWords, clearsOneColumn, commitValueWords, commitWords, isSelfDescribingKind, type CommitWordsInput } from './commitWords.js';

type Json = Record<string, unknown>;
const who = { id: 'c1', at: 'c1', by: 'agent', computedBy: 'system', correlationId: 'label 1' };

/** At least one well-formed act of every kind the ordered history records. */
const ACTS: Readonly<Record<string, readonly Json[]>> = {
  select: [
    { kind: 'select', viewId: 'bar', field: 'category', value: 'Formal' },
    { kind: 'select', viewId: 'bar', field: 'category', value: { values: ['A', 2.5, null], exclude: true } },
    { kind: 'select', viewId: 'heatmap', field: 'price × category', fields: ['price', 'category'], value: [[100, 150], 'Formal'] },
    { kind: 'select', viewId: 'net~edges', field: 'source ↔ target', fields: ['source', 'target'], value: { seed: 'a', derivation: 'ego', hops: 1, ids: ['a', 'b'] } },
    { kind: 'select', viewId: 'bar', field: 'category', omitted: { value: 'too-large' } },
  ],
  filter: [
    { kind: 'filter', viewId: 'scatter', field: 'price', value: [100, 150.25] },
    { kind: 'filter', viewId: 'line', field: 'day', value: ['2026-01-01', null] },
  ],
  annotate: [{ kind: 'annotate', viewId: `${ANNOTATION_VIEW_PREFIX}c3`, field: 'c3', value: 'look here' }],
  analyze: [{ kind: 'analyze', viewId: `${ANALYSIS_VIEW_PREFIX}groupby`, field: '__analysis__', value: { id: 'groupby', table: 't' } }],
  reencode: [{ kind: 'reencode', viewId: `${ENCODING_VIEW_PREFIX}scatter`, field: 'x', value: 'rating' }],
  link: [{ kind: 'link', viewId: `${LINK_VIEW_PREFIX}bar:point→scatter`, field: 'response', value: { source: 'bar', kind: 'point', target: 'scatter', response: 'filter' } }],
  describe: [{ kind: 'describe', viewId: `${PROSE_VIEW_PREFIX}scatter`, field: 'title', value: 'Prices' }],
  navigate: [{ kind: 'navigate', viewId: `${LAYOUT_VIEW_PREFIX}dashboard`, field: 'preset', value: 'focus' }],
  clear: [
    { kind: 'clear', viewId: 'bar', field: 'category', value: null },
    { kind: 'clear', viewId: 'heatmap', field: 'price × category', fields: ['price', 'category'], value: null },
  ],
  commit: [{ kind: 'commit', viewId: `${CHART_VIEW_PREFIX}x`, field: '__chart__', value: 'spec' }],
  seek: [{ kind: 'seek', to: 's3' }],
  fork: [{ kind: 'fork', to: 's2' }],
  'switch-path': [{ kind: 'switch-path', name: 'main', to: 's4' }],
  'new-path': [{ kind: 'new-path', name: 'try', to: 's2' }],
  'rename-path': [{ kind: 'rename-path', from: 'try', name: 'kept' }],
  archive: [{ kind: 'archive', name: 'old' }],
  restore: [{ kind: 'restore', name: 'old' }],
  discard: [{ kind: 'discard', name: 'main', to: 's2', kept: 'main-rest' }],
  bookmark: [{ kind: 'bookmark', op: 'create', bookmark: 'b1', name: 'Big week' }, { kind: 'bookmark', op: 'rename', bookmark: 'b1', name: 'Bigger week' }],
  refused: [{ kind: 'refused', op: 'seek', code: 'no-such-target', target: 's9' }],
};

/** A well-formed commit of every clause kind, and of the lanes that read their own way. */
const COMMITS: readonly Json[] = [
  { viewId: 'bar', kind: 'point', field: 'category', value: 'Formal' },
  { viewId: 'bar', kind: 'point', field: 'category', value: null },
  { viewId: 'scatter', kind: 'interval', field: 'price', value: [100, 150] },
  { viewId: 'bar', kind: 'match', field: 'category', value: { values: ['A', 'B'], exclude: false } },
  { viewId: 'heatmap', kind: 'cell', field: 'price × category', fields: ['price', 'category'], value: [[null, 150], 'Formal'] },
  { viewId: 'net~edges', kind: 'neighbourhood', field: 's ↔ t', fields: ['s', 't'], value: { seed: 'a', derivation: 'path', hops: null, to: 'z', ids: ['a', 'z'] } },
  { viewId: `${LINK_VIEW_PREFIX}bar:point→scatter`, kind: 'point', field: 'response', value: { source: 'bar', kind: 'point', target: 'scatter', response: 'filter' } },
  { viewId: `${ANALYSIS_VIEW_PREFIX}rate`, kind: 'point', field: '__analysis__', value: { id: 'rate' } },
];

/** Fields a broken act or commit may GAIN, beside the ones its template has. */
const EXTRA_KEYS = ['kind', 'by', 'computedBy', 'viewId', 'field', 'value', 'fields', 'omitted', 'correlationId'];

/** A small seeded generator of arbitrary JSON (mulberry32), biased towards the keys an act and its bodies hold. */
function arbitraryJson(seed: number): () => unknown {
  let t = seed;
  const next = () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(items: readonly T[]): T => items[Math.floor(next() * items.length)]!;
  const KEYS = [...EXTRA_KEYS, 'to', 'name', 'from', 'op', 'code', 'values', 'exclude', 'ids', 'seed', 'derivation', 'hops', 'source', 'target', 'response', 'id', 'x'];
  const TEXT = ['', 'a', 'Formal', 'q"\nr‮', 'x'.repeat(70), 'too-large', 'user', 'select', 'filter', 'clear', 'cell', 'interval', 'match', 'point', 'ego', '__analysis__', `${LINK_VIEW_PREFIX}a:b→c`];
  const SCALARS: readonly unknown[] = [null, true, false, 0, -1, 1.5, -0.004, 1e21, 2 ** 53, ...TEXT];
  const json = (depth: number): unknown => {
    const roll = next();
    if (depth > 2 || roll < 0.5) return pick(SCALARS);
    if (roll < 0.72) return Array.from({ length: Math.floor(next() * 4) }, () => json(depth + 1));
    const out: Json = {};
    for (let i = Math.floor(next() * 5); i > 0; i--) out[pick(KEYS)] = json(depth + 1);
    return out;
  };
  return () => json(0);
}

type Path = readonly (string | number)[];
const DROP = Symbol('drop');

/** Every path to a part of `value`, to three levels deep: a field, a part of a body, an element of a list. */
function pathsOf(value: unknown, at: Path = []): Path[] {
  if (at.length >= 3 || value === null || typeof value !== 'object') return [];
  const keys: (string | number)[] = Array.isArray(value) ? value.map((_, i) => i) : Object.keys(value);
  return keys.flatMap((key) => [[...at, key], ...pathsOf((value as Json)[key as string], [...at, key])]);
}

/** A copy of `root` with the part at `path` dropped (a list element is spliced out) or set. */
function broken(root: Json, path: Path, to: unknown): Json {
  const copy = structuredClone(root);
  let parent: unknown = copy;
  for (const key of path.slice(0, -1)) parent = (parent as Json)[key as string];
  const last = path[path.length - 1]!;
  if (to !== DROP) (parent as Json)[last as string] = to;
  else if (Array.isArray(parent)) parent.splice(last as number, 1);
  else delete (parent as Json)[last as string];
  return copy;
}

/** Every broken form of one template: each part in turn, then each pair of top-level fields. */
function brokenForms(template: Json, arbitrary: () => unknown): Json[] {
  const forms: Json[] = [template];
  const replacements = () => [DROP, null, arbitrary(), arbitrary(), arbitrary(), arbitrary()];
  const paths = [...pathsOf(template), ...EXTRA_KEYS.filter((key) => !Object.hasOwn(template, key)).map((key) => [key])];
  for (const path of paths) for (const to of replacements()) forms.push(broken(template, path, to));
  const fields = [...new Set([...Object.keys(template), ...EXTRA_KEYS])];
  for (let i = 0; i < fields.length; i++) {
    for (let j = i + 1; j < fields.length; j++) {
      for (const a of [DROP, null, arbitrary()]) for (const b of [DROP, null, arbitrary()]) forms.push(broken(broken(template, [fields[i]!], a), [fields[j]!], b));
    }
  }
  return forms;
}

/** The record's own clear shape: a `null` value on a one-column selection verb (projected as `clear`), or on a cell or walk. */
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const actClears = (act: unknown): boolean => isRecord(act) && act.value === null && ['clear', 'select', 'filter'].includes(act.kind as string);
const commitClears = (c: unknown): boolean => isRecord(c) && c.value === null && ['point', 'interval', 'match', 'cell', 'neighbourhood'].includes(c.kind as string);

const NEVER = ['[object Object]', 'undefined', 'NaN'];

/** Calls `say` and returns what is wrong with its answer, or nothing. */
function fault(say: () => unknown, clears: boolean | ((words: string) => boolean)): string | undefined {
  let answer: unknown;
  try {
    answer = say();
  } catch (thrown) {
    return `threw ${String((thrown as Error)?.message ?? thrown)}`;
  }
  const lines = Array.isArray(answer) ? answer : [answer];
  for (const words of lines) {
    if (typeof words !== 'string' || words.length === 0) return `answered ${JSON.stringify(words)}`;
    const bad = NEVER.find((text) => words.includes(text));
    if (bad !== undefined) return `printed ${bad}: ${words}`;
    const saysCleared = /\(cleared\)|cleared \d+ selection/.test(words);
    if (saysCleared && !(typeof clears === 'function' ? clears(words) : clears)) return `said cleared: ${words}`;
  }
  return undefined;
}

/** Runs every case, then fails once, naming the first input that met each kind of fault, and how many met it. */
function expectNoFaults(cases: Iterable<readonly [unknown, () => unknown, boolean | ((words: string) => boolean)]>): number {
  const first = new Map<string, string>();
  const met = new Map<string, number>();
  let count = 0;
  for (const [input, say, clears] of cases) {
    count++;
    const found = fault(say, clears);
    if (found === undefined) continue;
    const kind = found.split(':')[0]!;
    met.set(kind, (met.get(kind) ?? 0) + 1);
    if (!first.has(kind)) first.set(kind, `${found}  ←  ${JSON.stringify(input)}`);
  }
  expect([...first].map(([kind, example]) => `${met.get(kind)} of ${count}: ${example}`)).toEqual([]);
  return count;
}

describe('every sentence function is total over JSON', () => {
  it('has a well-formed template for every kind the record lists, and none for a kind it does not', () => {
    expect(Object.keys(ACTS).sort()).toEqual([...ORDERED_ACT_KINDS].sort());
  });

  it('actSentence, actWords and whoWords: every act of every kind, broken part by part and pair by pair, and arbitrary JSON', () => {
    const arbitrary = arbitraryJson(20261209);
    const acts: unknown[] = Object.values(ACTS).flat().flatMap((act) => brokenForms({ ...who, ...act }, arbitrary));
    acts.push(undefined, ...Array.from({ length: 4000 }, arbitrary));
    const count = expectNoFaults(acts.flatMap((act) => [
      [act, () => actSentence(act as ActToSay), actClears(act)],
      [act, () => actWords(act as ActToSay), actClears(act)],
      [act, () => whoWords(act as ActToSay), false],
    ] as const));
    expect(count).toBeGreaterThan(60_000); // the broken forms did not collapse: 65,436 cases today
  });

  it('commitWords and commitValueWords: every clause kind, broken part by part and pair by pair, with any second argument', () => {
    const arbitrary = arbitraryJson(9);
    const commits: unknown[] = COMMITS.flatMap((c) => brokenForms(c, arbitrary));
    commits.push(undefined, ...Array.from({ length: 4000 }, arbitrary));
    const textArgument = (i: number): unknown => (i % 5 === 0 ? arbitrary() : undefined);
    expectNoFaults(commits.flatMap((c, i) => [
      [c, () => commitWords(c as CommitWordsInput, textArgument(i) as never), commitClears(c)],
      [c, () => commitValueWords(c as CommitWordsInput, textArgument(i) as never), commitClears(c)],
    ] as const));
  });

  it('every function that takes options answers for any options, and labels made of any JSON', () => {
    const arbitrary = arbitraryJson(4242);
    const labelled = (i: number): unknown => (i % 3 === 0 ? arbitrary() : { labels: i % 2 === 0 ? { bar: arbitrary(), scatter: 'Scatter', 'net~edges': arbitrary() } : arbitrary(), listed: arbitrary() });
    const acts: unknown[] = Object.values(ACTS).flat().flatMap((act) => brokenForms({ ...who, ...act }, arbitrary));
    const count = expectNoFaults(acts.flatMap((act, i) => [
      [act, () => actSentence(act as ActToSay, labelled(i) as never), actClears(act)],
      [act, () => actWords(act as ActToSay, labelled(i + 1) as never), actClears(act)],
    ] as const));
    expect(count).toBeGreaterThan(30_000); // 35,622 cases today
    const commits: unknown[] = COMMITS.flatMap((c) => brokenForms(c, arbitrary));
    expectNoFaults(commits.flatMap((c, i) => [
      [c, () => commitWords(c as CommitWordsInput, undefined, labelled(i) as never), commitClears(c)],
      [c, () => commitValueWords(c as CommitWordsInput, undefined, labelled(i) as never), commitClears(c)],
    ] as const));
    const runs: unknown[] = [];
    for (let i = 0; i < acts.length; i += 3) runs.push(acts.slice(i, i + 3));
    expectNoFaults(runs.map((list, i) => [list, () => groupedSentences(list as ActToSay[], labelled(i) as never), true] as const));
  });

  it('the small helpers answer for any argument: the analysis lane, the clear rule and the two-column rule', () => {
    const arbitrary = arbitraryJson(31);
    const values = [undefined, '__analysis__', 'pValue', `${ANALYSIS_VIEW_PREFIX}rate`, ...Array.from({ length: 600 }, arbitrary)];
    for (const field of values.slice(0, 40)) {
      for (const viewId of values.slice(0, 40)) {
        const words = analysisLaneWords(field as string, viewId as string, arbitrary() as never);
        if (words !== undefined) expect(fault(() => words, false)).toBeUndefined();
      }
    }
    for (const value of values) {
      expect(typeof clearsOneColumn(value as CommitWordsInput)).toBe('boolean');
      expect(typeof isSelfDescribingKind(value as string)).toBe('boolean');
    }
  });

  it('groupedSentences: runs of broken acts under one label, and any JSON in place of the list', () => {
    const arbitrary = arbitraryJson(77);
    const acts = Object.values(ACTS).flat().flatMap((act) => brokenForms({ ...who, ...act }, arbitrary));
    const runs: unknown[][] = [];
    for (let i = 0; i < acts.length; i += 3) runs.push(acts.slice(i, i + 3));
    for (const clear of ACTS.clear!) runs.push([{ ...who, ...clear }, { ...who, ...clear }, broken({ ...who, ...clear }, ['value'], {})]);
    const lists: unknown[] = [...runs, undefined, null, 5, 'acts', { kind: 'seek' }, ...Array.from({ length: 2000 }, arbitrary)];
    expectNoFaults(lists.map((list) => {
      const clearing = Array.isArray(list) ? list.filter(actClears).length : 0;
      // "cleared N selections" only when N of the acts have the clear shape; "(cleared)" only when one does
      const honest = (words: string): boolean => Number(/cleared (\d+) selection/.exec(words)?.[1] ?? 1) <= clearing;
      return [list, () => groupedSentences(list as ActToSay[]), honest] as const;
    }));
  });

  it('two answers the re-read found, said in general words', () => {
    expect(actSentence({ kind: 'filter', field: 'price' })).toBe('an unknown actor: price (a value these words cannot say)');
    expect(actWords({ kind: 'select', field: 'p', value: { values: 5 } })).toBe('p (a value these words cannot say)');
    expect(actWords({ kind: 'select', field: 'p × q', fields: ['a', 'b'], value: {} })).toBe('p × q (a value these words cannot say)');
    expect(whoWords(null as never)).toBe('an unknown actor');
    expect(groupedSentences(null as never)).toEqual(['acts that cannot be said: they are not a list']);
  });

  it('and the others the generator met on the old line, each said in words', () => {
    expect(actWords({ kind: 'refused', code: 'no-such-target' })).toBe('was refused: none (no-such-target)');
    // CHANGED ON PURPOSE (a stored range says its reading): this said "day (a value these words cannot say)"
    expect(actWords({ kind: 'filter', field: 'day', value: [null, null] })).toBe('day = any value (no bound on either side)');
    expect(actWords({ kind: 'annotate', field: 'c3', value: null })).toBe('c3 = ∅'); // only a selection act clears
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 'category', value: '' })).toBe('category = ""');
    expect(commitWords({ viewId: 'bar', field: 'category', value: null } as never)).toBe('category = ∅'); // no clause kind: not the clear shape
    expect(commitWords({ viewId: 'bar', kind: 'point', field: 7, value: 'A' } as never)).toBe('a column these words cannot name = A');
    expect(commitWords(null as never, 5 as never)).toBe('a column these words cannot name (a value these words cannot say)');
    expect(commitValueWords({ kind: 'point', value: Number.NaN })).toBe('a value these words cannot say'); // not JSON, and never printed
  });
});
