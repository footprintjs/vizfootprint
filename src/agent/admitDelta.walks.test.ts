/**
 * GENERATED WALKS — case p of the table in `admitDelta.test.ts`.
 *
 * For a walk of state changes, every held answer i is tried against the delta asked since every answer j.
 * The door must answer ok exactly when i = j, and then the result is the full answer read at the reply's
 * position, byte for byte. Before (main at 04d827b) the door answered ok for pairs with i ≠ j too.
 *
 * Two kinds of walk, each over the typed fixture and over inline rows that declare no types:
 *  - without a read grant, over changes that each land a commit, so every answer has an `asOf` of its own;
 *  - with a read grant, ending on three changes that move the answer and leave the cursor where it was
 *    (a bookmark, a path event, a gap row), where only `basis.readPosition` tells the answers apart.
 */
import { describe, it, expect } from 'vitest';
import { buildDashboard, vizAsTools, applySurfaceDelta } from './index.js';
import type { VizToolsPort } from './index.js';
import { makeDashboardDef } from '../session/dashboard.fixture.js';
import { basisOf, here, text, untypedDef, type Answer } from './admitDelta.coverage.helpers.js';

/** A small seeded generator, so a failing walk can be run again from its seed. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Change = readonly [tool: string, args: (n: number) => Record<string, unknown>];
/** State changes: ones that land a commit, and three that move an answer without moving the cursor. */
const COMMITS: readonly Change[] = [
  ['viz.dispatch', (n) => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: [10 + n, 200 + n] })],
  ['viz.dispatch', (n) => ({ verb: 'select', viewId: 'bar', field: 'category', value: `value ${n}` })],
  ['viz.dispatch', (n) => ({ verb: 'annotate', target: 'bar', note: `note ${n}` })],
  ['viz.dispatch', () => ({ verb: 'filter', viewId: 'scatter', field: 'price', range: null })],
];
const BESIDE_THE_LOG: readonly Change[] = [
  ['viz.bookmark', (n) => ({ label: `bookmark ${n}` })], // moves `bookmarks` and `time`
  ['viz.paths', () => ({ action: 'switch', name: 'main' })], // a path event: moves `paths`
  ['viz.compare', () => ({ a: 'no such path', b: 'main' })], // refused, and files a gap row: moves `gaps`
];

describe.each([
  ['the typed fixture', makeDashboardDef],
  ['inline rows that declare no types', untypedDef],
])('p · generated walks over %s: held answer i against the delta asked since answer j', (_name, def) => {
  /**
   * `length` changes drawn from `changes` by the seed, then every change of `last`, so a walk can be made to end on
   * them. A step is kept when the answer moved; with `evenRefused`, a refused call that moved the answer counts too.
   */
  async function walk(port: VizToolsPort, positionOf: (answer: Answer) => string, changes: readonly Change[], seed: number, length: number,
    last: readonly Change[] = [], evenRefused = false) {
    const next = seeded(seed);
    const fulls: Answer[] = [await here(port)];
    const deltas: Answer[] = [];
    for (let n = 0; n < length + last.length; n++) {
      const [tool, args] = n < length ? changes[Math.floor(next() * changes.length)]! : last[n - length]!;
      const result = (await port.call(tool, args(n))) as { ok?: boolean };
      if (result.ok !== true && !evenRefused) continue;
      const delta = await here(port, { since: positionOf(fulls[fulls.length - 1]!) });
      const full = await here(port);
      if (text(full) === text(fulls[fulls.length - 1])) continue;
      deltas.push(delta);
      fulls.push(full);
    }
    return { fulls, deltas };
  }

  function everyPair(fulls: readonly Answer[], deltas: readonly Answer[], seed: number): void {
    expect(deltas.length).toBeGreaterThan(3);
    for (const [j, delta] of deltas.entries()) {
      expect(delta['since']).toMatchObject({ served: 'delta' });
      for (const [i, held] of fulls.entries()) {
        const result = applySurfaceDelta(held, delta);
        expect({ seed, i, j, ok: result.ok }).toEqual({ seed, i, j, ok: i === j });
        if (result.ok) expect({ seed, j, answer: text(result.answer) }).toEqual({ seed, j, answer: text(fulls[j + 1]) });
        else expect(result.detail).toContain('Nothing was applied.');
      }
    }
  }

  it.each([1, 2, 3, 4, 5, 6])('without a grant, over changes that each land a commit (seed %i)', async (seed) => {
    const port = vizAsTools(buildDashboard(def()).createSession({ as: 'agent' }));
    const { fulls, deltas } = await walk(port, (answer) => answer['asOf'] as string, COMMITS, seed, 9);
    // every answer of this walk stands at a cursor of its own, so `asOf` tells them apart
    expect(new Set(fulls.map((full) => full['asOf'])).size).toBe(fulls.length);
    everyPair(fulls, deltas, seed);
  });

  it.each([1, 2, 3, 4, 5, 6])('with a read grant, over commits and changes beside the log (seed %i)', async (seed) => {
    const session = buildDashboard(def()).createSession({ as: 'agent' });
    const grant = { session, reader: 'walker', revision: '1' };
    const port = vizAsTools(session, { readPosition: () => grant });
    const { fulls, deltas } = await walk(port, (answer) => basisOf(answer)['readPosition']!, [...COMMITS, ...BESIDE_THE_LOG], seed, 7, BESIDE_THE_LOG, true);
    // the last three answers moved `bookmarks`, `paths` and `gaps` at one cursor (`asOf`), and each has a read position of its own
    const [beforeThem, ...moved] = fulls.slice(-4);
    expect(moved.map((full) => full['asOf'])).toEqual(Array(3).fill(beforeThem!['asOf']));
    expect(moved.map((full, at) => Object.keys(full).filter((part) => text(full[part]) !== text(fulls[fulls.length - 4 + at]![part]) && part !== 'basis')))
      .toEqual([['bookmarks', 'time'], ['paths'], ['gaps']]);
    expect(new Set(fulls.map((full) => basisOf(full)['readPosition'])).size).toBe(fulls.length);
    everyPair(fulls, deltas, seed);
  });
});
