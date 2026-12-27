/**
 * ONE ABSENT NEAR COLUMN COSTS ONLY ITS OWN RELATION — the travel's one joint
 * ask (`session.ts` · `nearValues`) projects every near column of the source
 * table's relations; when the engine refuses it (a near column is not there
 * yet, e.g. a formula that lands later), each column is asked on its own, so
 * every relation gets exactly the answer it gets when it is the only one.
 *
 * | case | joint ask with no fallback (f9c4aee) | after (live and replayed) |
 * |---|---|---|
 * | relations `k0 → f0`, `k9 → f1`; `k9` not on the rows; pick `cat = c1` | f0 untravelled (6 of 6 rows), the reason names `cat`, never `k9` | f0 travels `code IN [a1, a0, a3, a2]` (4 of 6); f1 refused in the engine's words, naming `k9` |
 * | R = 3, every subset of near columns absent, declared or not | every relation refused once one is absent | each relation's clauses, row count and refusal equal the session where it is the only relation |
 * | the formula lands `k9`, then a second pick | both travel | both travel (unchanged) |
 * | every near column present | one ask | one ask (the fallback is not reached) |
 * | one of three near columns absent | — | the joint ask, then one ask per column: 1 + 3 for that pick |
 *
 * The real DuckDB engine was run against the same table of cases out of
 * tree, both engines, against main and this branch: equal replies.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, layerAddress } from '../../../def/index.js';
import type { DashboardDef } from '../../../def/index.js';
import type { Cause } from '../../../cause/index.js';
import type { Row } from '../../../data/index.js';
import { memoryProvider } from '../../../data/memoryProvider.js';
import { serializeLog } from '../../../log/index.js';
import type { InteractionSession } from '../../index.js';
import { allCalculations } from '../../../calculations/index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const SOURCE = layerAddress('source', 'src');
const LETTERS = ['a', 'b', 'd'];
const farOf = (j: number): string => layerAddress(`far${j}`, `f${j}`);

/** Twelve source rows; near column `k<j>` holds `<letter j><n>`, and every `absent` column is left off the rows. */
function rows(absent: readonly number[]): Row[] {
  return Array.from({ length: 12 }, (_, i) => {
    const row: Row = { id: `r${i}`, cat: `c${i % 3}`, v: i };
    [i % 4, i % 2, i % 5].forEach((n, j) => {
      if (!absent.includes(j)) row[`k${j}`] = `${LETTERS[j]}${n}`;
    });
    return row;
  });
}

/** Three far tables; `related` names which relations `src.k<j> → f<j>.code` are declared; `declared` declares every near column on `src`. */
function deskDef(opts: { readonly absent: readonly number[]; readonly related: readonly number[]; readonly declared?: boolean; readonly near?: readonly string[] }): DashboardDef {
  const near = opts.near ?? ['k0', 'k1', 'k2'];
  return {
    meta: { title: 'missing near' },
    data: {
      src: { rows: rows(opts.absent), key: 'id', ...(opts.declared ? { columns: { id: { role: 'identifier' }, cat: { role: 'dimension' }, v: { role: 'measure' }, ...Object.fromEntries(near.map((k) => [k, { role: 'dimension' }])) } } : {}) },
      ...Object.fromEntries([0, 1, 2].map((j) => [`f${j}`, { rows: Array.from({ length: 6 }, (_, i) => ({ code: `${LETTERS[j]}${i}`, label: `L${i}` })), key: 'code' }])),
    },
    actors: { source: { actor: 'user' }, far0: { actor: 'user' }, far1: { actor: 'user' }, far2: { actor: 'user' } },
    encodings: [
      { viewId: 'source', chartKind: 'point', channels: ['x', 'y'], layers: [{ layerId: 'src', table: 'src', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'v' } }] },
      ...[0, 1, 2].map((j) => ({ viewId: `far${j}`, chartKind: 'bar', channels: ['x'], layers: [{ layerId: `f${j}`, table: `f${j}`, chartKind: 'bar', channels: ['x'], initial: { x: 'label' } }] })),
    ],
    relations: opts.related.map((j) => ({ from: { table: 'src', column: near[j]! }, to: { table: `f${j}`, column: 'code' } })),
    defaultTable: 'src',
  } as unknown as DashboardDef;
}

async function pick(s: InteractionSession, value: string): Promise<void> {
  const r = await s.dispatch({ verb: 'select', viewId: SOURCE, field: 'cat', value, cause });
  expect(r.ok, JSON.stringify(r)).toBe(true);
}

/** One relation's reply at the cursor: what its far chart carries, how many rows it keeps, and every refusal the session filed naming its near column. */
async function replyOf(s: InteractionSession, j: number, near = `k${j}`): Promise<unknown> {
  const q = await s.viewQuery({ viewId: farOf(j) });
  return { clauses: s.clausesFor(farOf(j)), count: q.ok ? q.count : q.rejected, refusals: s.gaps().filter((g) => g.detail.includes(`src.${near}`)).map((g) => [g.code, g.detail]) };
}

describe('the reader\'s case: relations k0 → f0 and k9 → f1, where k9 is not on the rows yet', () => {
  const near = ['k0', 'k9', 'k2'];
  const def = (): DashboardDef => deskDef({ absent: [], related: [0, 1], near });

  it('f0 travels as it does when it is the only relation; f1 is refused in words that name k9 — live and replayed', async () => {
    const s = buildDashboard(def(), { analyses: allCalculations }).createSession();
    await pick(s, 'c1');
    expect(s.clausesFor(farOf(0)).map((c) => [c.clause, c.via?.rows])).toEqual([[{ kind: 'match', field: 'code', values: ['a1', 'a0', 'a3', 'a2'] }, 4]]);
    const q = await s.viewQuery({ viewId: farOf(0) });
    expect(q.ok && q.count).toBe(4);
    expect(s.gaps().map((g) => g.detail)).toEqual([expect.stringMatching(/could not travel src\.k9 → f1\.code .*no column "k9"/)]);

    const alone = (j: number): InteractionSession => buildDashboard(deskDef({ absent: [], related: [j], near }), { analyses: allCalculations }).createSession();
    for (const j of [0, 1]) {
      const a = alone(j);
      await pick(a, 'c1');
      expect(await replyOf(s, j, near[j]), `relation ${j}, live`).toEqual(await replyOf(a, j, near[j]));
    }
    const t = buildDashboard(def(), { analyses: allCalculations }).createSession();
    expect((await t.replay(serializeLog(s.log.records))).ok).toBe(true);
    for (const j of [0, 1]) expect(t.clausesFor(farOf(j)), `relation ${j}, replayed`).toEqual(s.clausesFor(farOf(j)));
  });

  it('once a formula lands k9, a second pick travels both relations', async () => {
    const s = buildDashboard(def(), { analyses: allCalculations }).createSession();
    await pick(s, 'c1');
    const a = await s.dispatch({ verb: 'analyze', analysisId: 'u', table: 'src', def: { builtin: 'formula', expression: 'v * 1', name: 'k9', table: 'src' }, cause } as never);
    expect(a.ok).toBe(true);
    await pick(s, 'c2');
    expect([0, 1].map((j) => s.clausesFor(farOf(j)).some((c) => c.via !== undefined))).toEqual([true, true]);
  });
});

describe('R = 3, every subset of near columns absent: each relation answers as it does alone', () => {
  const subsets = [0, 1, 2, 3, 4, 5, 6, 7].map((mask) => [0, 1, 2].filter((j) => mask & (1 << j)));
  for (const absent of subsets) {
    for (const declared of [false, true]) {
      it(`absent [${absent.join(', ')}], near columns ${declared ? 'declared' : 'not declared'}`, async () => {
        const dash = buildDashboard(deskDef({ absent, related: [0, 1, 2], declared }), { analyses: allCalculations });
        const s = dash.createSession();
        await pick(s, 'c1');
        const t = dash.createSession();
        expect((await t.replay(serializeLog(s.log.records))).ok).toBe(true);
        for (const j of [0, 1, 2]) {
          const a = buildDashboard(deskDef({ absent, related: [j], declared }), { analyses: allCalculations }).createSession();
          await pick(a, 'c1');
          const expected = await replyOf(a, j);
          expect(await replyOf(s, j), `relation ${j}, live`).toEqual(expected);
          expect(t.clausesFor(farOf(j)), `relation ${j}, replayed`).toEqual(a.clausesFor(farOf(j)));
          expect(s.clausesFor(farOf(j)).some((c) => c.via !== undefined), `relation ${j} travels`).toBe(!absent.includes(j));
        }
      });
    }
  }
});

describe('what the fallback costs', () => {
  /** A session whose source provider records the near columns of every ask. */
  function counted(absent: readonly number[]): { readonly s: InteractionSession; readonly asks: (readonly string[])[] } {
    const provider = memoryProvider(rows(absent), { tableName: 'src' });
    const evaluate = provider.evaluate.bind(provider);
    const asks: (readonly string[])[] = [];
    provider.evaluate = async (table, clause, options) => {
      const near = (options?.columns ?? []).filter((c) => /^k\d$/.test(c));
      if (near.length > 0) asks.push(near);
      return evaluate(table, clause, options);
    };
    return { s: buildDashboard(deskDef({ absent, related: [0, 1, 2] }), { analyses: allCalculations, providers: { src: provider } }).createSession(), asks };
  }

  it('every near column present: one ask per pick, every column in it', async () => {
    const { s, asks } = counted([]);
    await pick(s, 'c1');
    await pick(s, 'c2');
    expect(asks).toEqual([['k0', 'k1', 'k2'], ['k0', 'k1', 'k2']]);
  });

  it('one absent: the refused joint ask, then one ask per column, for that pick only', async () => {
    const { s, asks } = counted([1]);
    await pick(s, 'c1');
    expect(asks).toEqual([['k0', 'k1', 'k2'], ['k0'], ['k1'], ['k2']]);
  });
});
