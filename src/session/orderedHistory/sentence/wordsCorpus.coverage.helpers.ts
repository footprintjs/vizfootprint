/**
 * A SEEDED CORPUS OF COMMITS — the input of the byte-identity check
 * (`./byteIdentity.test.ts`). The words every commit here reads were recorded
 * from the build of the branch point (`./byteIdentity.recorded.test.json`), so a
 * change that moves the words of any of them, with no option given or with a
 * label, fails that test.
 *
 * Every clause kind and every namespace an act lands under, with text that is
 * plain, long (past the sentence's cut of 60), escaped (quotes, a backslash, a
 * line break), non-Latin but left to right, and a byte order mark (U+FEFF). Text with a right-to-left
 * letter or a direction control is not here: its words change on purpose
 * (`./isolate.test.ts`).
 */
import type { CommitWordsInput } from './commitWords.js';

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

// U+FEFF, the byte order mark a CSV header may begin with, turns nothing and is said as it was
const TEXT = ['Formal', 'North', 'a "b"', 'back\\slash', 'line\nbreak', 'Ünïcødé', '日本', 'x'.repeat(75), '', 'R&D <one>', '\uFEFFregion', 'North\uFEFF'];
const VIEWS = ['bar', 'scatter', 'net~edges', 'map'];
const NUMBERS = [0, 1, 12.345, -3, 150, 1e6];

/** One commit of the corpus. */
function commitOf(r: ReturnType<typeof random>): CommitWordsInput {
  const t = (): string => r.pick(TEXT);
  const n = (): number => r.pick(NUMBERS);
  const view = r.pick(VIEWS);
  const values = Array.from({ length: Math.floor(r.next() * 12) }, () => (r.next() < 0.7 ? t() : n()));
  const shapes: (() => CommitWordsInput)[] = [
    () => ({ viewId: view, kind: 'point', field: t(), value: r.next() < 0.5 ? t() : n() }),
    () => ({ viewId: view, kind: 'point', field: t(), value: null }),
    () => ({ viewId: view, kind: 'interval', field: t(), value: [n(), r.next() < 0.5 ? n() + 1000 : { exclusive: n() + 1000 }] }),
    () => ({ viewId: view, kind: 'interval', field: t(), value: [null, '2026-05-31'] }),
    () => ({ viewId: view, kind: 'match', field: t(), value: { values, exclude: r.next() < 0.5 } }),
    () => ({ viewId: view, kind: 'cell', field: 'pair', fields: [t(), t()], value: [[1, 2], t()] }),
    () => ({ viewId: view, kind: 'neighbourhood', field: 'pair', fields: [t(), t()], value: { seed: t(), derivation: 'ego', hops: 1, ids: [t(), t()] } }),
    () => ({ viewId: `link:${t()}`, kind: 'point', field: 'edge', value: { source: r.pick(VIEWS), kind: t(), target: r.pick(VIEWS), response: t() } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'formula', name: t(), expression: t() } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'keyedColumn', name: t(), table: 'data', values: [], receipt: { [t()]: values } } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data', def: { builtin: 'groupBy', by: t(), measure: t() } } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: '__analysis__', value: { id: t(), table: 'data' } }),
    () => ({ viewId: `analysis:${t()}`, kind: 'point', field: 'pValue', value: { id: t(), table: 'data', p: 0.1 } }),
    () => ({ viewId: `encoding:${view}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: `prose:${view}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: `annotation:${t()}`, kind: 'point', field: t(), value: t() }),
    () => ({ viewId: 'layout:dashboard', kind: 'point', field: t(), value: t() }),
    () => ({ viewId: view, kind: 'point', field: 'window', value: { x: [n(), n() + 10] } }),
  ];
  return r.pick(shapes)();
}

/** `count` commits, the same for the same seed. */
export function wordsCorpus(seed: number, count: number): readonly CommitWordsInput[] {
  const r = random(seed);
  return Array.from({ length: count }, () => commitOf(r));
}

/** The labels the corpus is also said with: every view the corpus names, by a plain name. */
export const CORPUS_LABELS = { bar: 'Sales by month', scatter: 'Price × rating', net: 'Network', map: 'Regions' } as const;

/** The seed and the size the recorded words were made with. */
export const CORPUS_SEED = 20261209;
export const CORPUS_SIZE = 600;
