/**
 * HOW MANY TIMES A TRAVEL ASKS THE ENGINE — counted at the source table's own
 * provider, through the real doors (`dispatch` live, `replay` from the
 * serialized log). `bench/replay` measures the time; this file pins the count.
 *
 * | case | 3.2.0 | after |
 * |---|---|---|
 * | live: S picks on a table with R relations | S × R near asks | S near asks, each projecting all R near columns |
 * | replay of S distinct picks, R relations | S × R near asks | S near asks |
 * | replay of picks that repeat (c1, c2, c1, c1) | one per landing (4 × R) | one per distinct pick (2) |
 * | the same picks, read at every position, live and replayed | equal | equal (the shared fold answers what the walk answered) |
 * | after the replay | — | the pass's fold map is held by nothing on the session |
 * | no relation declared | no near ask | no near ask |
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, layerAddress } from '../def/index.js';
import type { DashboardDef } from '../def/index.js';
import type { Cause } from '../cause/index.js';
import type { Row } from '../data/index.js';
import { memoryProvider } from '../data/memoryProvider.js';
import { serializeLog } from '../log/index.js';
import type { InteractionSession } from './index.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a test' };
const R = 3;
const NEAR = Array.from({ length: R }, (_, j) => `k${j}`);
const SOURCE = layerAddress('source', 'src');
const FAR_VIEWS = Array.from({ length: R }, (_, j) => layerAddress(`far${j}`, `f${j}`));

const ROWS: readonly Row[] = Array.from({ length: 40 }, (_, i) => ({ id: `r${i}`, cat: `c${i % 4}`, v: i, k0: `a${i % 5}`, k1: `b${i % 3}`, k2: `d${i % 7}` }));
const FAR: readonly (readonly Row[])[] = [
  Array.from({ length: 5 }, (_, i) => ({ code: `a${i}`, label: `A${i}` })),
  Array.from({ length: 3 }, (_, i) => ({ code: `b${i}`, label: `B${i}` })),
  Array.from({ length: 7 }, (_, i) => ({ code: `d${i}`, label: `D${i}` })),
];

function deskDef(related: boolean): DashboardDef {
  return {
    meta: { title: 'travel asks' },
    data: {
      src: { rows: [...ROWS], key: 'id', columns: { id: { role: 'identifier' }, cat: { role: 'dimension' }, v: { role: 'measure' }, k0: { role: 'dimension' }, k1: { role: 'dimension' }, k2: { role: 'dimension' } } },
      ...Object.fromEntries(FAR.map((rows, j) => [`f${j}`, { rows: [...rows], key: 'code', columns: { code: { role: 'identifier' }, label: { role: 'dimension' } } }])),
    },
    actors: { source: { actor: 'user', label: 'Source' }, ...Object.fromEntries(FAR.map((_, j) => [`far${j}`, { actor: 'user', label: `Far ${j}` }])) },
    encodings: [
      { viewId: 'source', chartKind: 'point', channels: ['x', 'y'], layers: [{ layerId: 'src', table: 'src', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'v' } }] },
      ...FAR.map((_, j) => ({ viewId: `far${j}`, chartKind: 'bar', channels: ['x'], layers: [{ layerId: `f${j}`, table: `f${j}`, chartKind: 'bar', channels: ['x'], initial: { x: 'label' } }] })),
    ],
    ...(related ? { relations: NEAR.map((k, j) => ({ from: { table: 'src', column: k }, to: { table: `f${j}`, column: 'code' } })) } : {}),
    defaultTable: 'src',
  } as unknown as DashboardDef;
}

/** A session over a source provider that records every ask projecting a near column, and the columns it projected. */
function counted(related: boolean): { readonly s: InteractionSession; readonly nearAsks: (readonly string[])[] } {
  const provider = memoryProvider([...ROWS], { tableName: 'src' });
  const evaluate = provider.evaluate.bind(provider);
  const nearAsks: (readonly string[])[] = [];
  provider.evaluate = async (table, clause, options) => {
    const columns = options?.columns ?? [];
    if (columns.some((c) => NEAR.includes(c))) nearAsks.push([...columns]);
    return evaluate(table, clause, options);
  };
  return { s: buildDashboard(deskDef(related), { providers: { src: provider } }).createSession(), nearAsks };
}

async function pick(s: InteractionSession, value: string): Promise<void> {
  const r = await s.dispatch({ verb: 'select', viewId: SOURCE, field: 'cat', value, cause });
  if (!r.ok) throw new Error(JSON.stringify(r.rejection));
}

/** Every far view's carried clauses at the cursor. */
const carried = (s: InteractionSession): unknown => FAR_VIEWS.map((v) => s.clausesFor(v));

describe('a travel asks the source engine once per selection, every near column in that one ask', () => {
  it('live: S picks over R relations ask S times, each ask projecting all R near columns', async () => {
    const { s, nearAsks } = counted(true);
    for (const v of ['c0', 'c1', 'c2']) await pick(s, v);
    expect(nearAsks).toHaveLength(3);
    for (const columns of nearAsks) expect([...columns].sort()).toEqual(NEAR);
  });

  it('a replay of S distinct picks asks S times, not S × R', async () => {
    const walked = counted(true);
    for (const v of ['c0', 'c1', 'c2', 'c3']) await pick(walked.s, v);
    const replayed = counted(true);
    expect((await replayed.s.replay(serializeLog(walked.s.log.records))).ok).toBe(true);
    expect(replayed.nearAsks).toHaveLength(4);
    for (const columns of replayed.nearAsks) expect([...columns].sort()).toEqual(NEAR);
  });

  it('a replay asks once for a pick the log repeats, and every position reads what the walk read', async () => {
    const walked = counted(true);
    for (const v of ['c1', 'c2', 'c1', 'c1']) await pick(walked.s, v);
    const replayed = counted(true);
    expect((await replayed.s.replay(serializeLog(walked.s.log.records))).ok).toBe(true);
    expect(replayed.nearAsks, 'one ask for c1, one for c2').toHaveLength(2);
    for (const r of walked.s.log.records) {
      walked.s.seek(r.id);
      replayed.s.seek(r.id);
      expect(carried(replayed.s), `at ${r.id}`).toEqual(carried(walked.s));
    }
    expect(JSON.stringify(carried(walked.s))).toContain('"kind":"match"'); // the clauses did travel
  });

  it('the pass keeps its folds only while it runs: after the replay no field of the session holds a fold key', async () => {
    const walked = counted(true);
    for (const v of ['c1', 'c2', 'c1']) await pick(walked.s, v);
    const replayed = counted(true);
    expect((await replayed.s.replay(serializeLog(walked.s.log.records))).ok).toBe(true);
    const fields = Object.values(replayed.s as unknown as Record<string, unknown>);
    const keyed = fields.filter((f): f is Map<unknown, unknown> => f instanceof Map && [...f.keys()].some((k) => typeof k === 'string' && k.startsWith('["src"')));
    expect(keyed).toEqual([]);
  });

  it('no relation declared: nothing travels, nothing is asked for a near column, live or replayed', async () => {
    const walked = counted(false);
    for (const v of ['c0', 'c1']) await pick(walked.s, v);
    const replayed = counted(false);
    expect((await replayed.s.replay(serializeLog(walked.s.log.records))).ok).toBe(true);
    expect(walked.nearAsks).toEqual([]);
    expect(replayed.nearAsks).toEqual([]);
  });
});
