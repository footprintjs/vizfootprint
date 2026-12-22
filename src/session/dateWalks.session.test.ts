/**
 * A WALK OVER DATES IS ONE ANSWER ON BOTH ENGINES. The in-memory engine hands back the `Date` objects it was given, and
 * DuckDB hands the same column back as ISO text. So a walk that starts from a `Date`, from the ISO text a saved record
 * holds, or from a plain day must find the same nodes, the same distance and the same rows on either.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Cause } from '../cause/index.js';
import type { NeighbourhoodValueBody, WalkAsk } from '../data/index.js';
import { buildDashboardAsync } from '../def/index.js';
import type { Dashboard, DashboardDef } from '../def/index.js';
import type { CommitRecord } from '../log/index.js';
import { commitWords } from './orderedHistory/sentence/commitWords.js';

type TableDef = DashboardDef['data'][string];
const by: Cause = { requestedBy: 'user', computedBy: 'user' };
const day = (n: number) => new Date(Date.UTC(2026, 2, n));
const iso = (n: number) => day(n).toISOString();
const text = (n: number) => iso(n).slice(0, 10);

/** A chain 1 → 2 → 3, and a pair 5 → 6 that nothing joins to it. */
const TIES = [[1, 2], [2, 3], [5, 6]] as const;
const DATES: TableDef = { rows: TIES.map(([from, to], at) => ({ tie: at, from: day(from), to: day(to) })) };
const CSV: TableDef = { csv: ['tie,from,to', ...TIES.map(([from, to], at) => `${at},${text(from)},${text(to)}`)].join('\n') };

const open = async (ties: TableDef, engine: 'memory' | 'wasm') => {
  const def: DashboardDef = {
    data: { days: { rows: [1, 2, 3, 5, 6].map((n) => ({ day: day(n) })), key: 'day' }, ties: { ...ties, engine } },
    actors: { chain: { actor: 'user' }, other: { actor: 'user' } },
    encodings: [{ viewId: 'chain', chartKind: 'table', channels: ['x'] }, { viewId: 'other', chartKind: 'table', channels: ['x'] }],
    capabilities: [{ viewId: 'chain', canProbe: true, encodings: ['point', 'neighbourhood'] }],
    defaultTable: 'ties',
    relations: [
      { from: { table: 'ties', column: 'from' }, to: { table: 'days', column: 'day' }, end: 'source' },
      { from: { table: 'ties', column: 'to' }, to: { table: 'days', column: 'day' }, end: 'target' },
    ],
  };
  const dashboard = await buildDashboardAsync(def);
  expect(dashboard.notes).toEqual([]); // it landed on the engine asked for
  return dashboard;
};

/** Each walk from day 2 (a path runs from day 1), the days it reaches in order, its distance, and the ties inside it. */
const WALKS: readonly { readonly walk: (spell: (n: number) => unknown) => WalkAsk; readonly from: number; readonly days: readonly number[]; readonly hops: number | null; readonly ties: readonly number[] }[] = [
  { walk: () => ({ derivation: 'ego' }), from: 2, days: [2, 1, 3], hops: 1, ties: [0, 1] },
  { walk: () => ({ derivation: 'component' }), from: 1, days: [1, 2, 3], hops: 2, ties: [0, 1] },
  { walk: () => ({ derivation: 'downstream' }), from: 2, days: [2, 3], hops: 1, ties: [1] },
  { walk: () => ({ derivation: 'upstream' }), from: 2, days: [2, 1], hops: 1, ties: [0] },
  { walk: (spell) => ({ derivation: 'path', to: spell(3) }), from: 1, days: [1, 2, 3], hops: 2, ties: [0, 1] },
  { walk: (spell) => ({ derivation: 'path', to: spell(6) }), from: 1, days: [1, 6], hops: null, ties: [] },
];
const SPELLINGS: readonly (readonly [string, (n: number) => unknown])[] = [['a `Date`', day], ['the ISO text of a saved record', iso], ['a plain day', text]];

describe.each<[string, TableDef, 'memory' | 'wasm', (n: number) => string]>([
  ['`Date` cells in memory', DATES, 'memory', iso],
  ['`Date` cells in DuckDB', DATES, 'wasm', iso],
  ['CSV days in memory', CSV, 'memory', text],
  ['CSV days in DuckDB', CSV, 'wasm', text],
])('%s', (_name, ties, engine, held) => {
  let dashboard: Dashboard;
  beforeAll(async () => void (dashboard = await open(ties, engine)));
  afterAll(async () => dashboard?.close());

  it.each(SPELLINGS)('every walk finds its days when it is asked with %s', async (_spelling, spell) => {
    for (const { walk, from, days, hops, ties: kept } of WALKS) {
      const asked = walk(spell);
      const session = dashboard.createSession();
      const landed = await session.dispatch({ verb: 'select', viewId: 'chain', field: 'from', seed: spell(from), walk: asked, cause: by });
      if (!landed.ok) throw new Error(JSON.stringify(landed));
      const record = landed.commit as CommitRecord & { readonly value: NeighbourhoodValueBody };
      // the record names each day as the edges hold it, its start included, and already in the form a save gives it
      expect(record.value, JSON.stringify(asked)).toEqual({
        seed: held(from), derivation: asked.derivation, hops, ids: days.map(held), ...(asked.derivation === 'path' && { to: held(days.at(-1)!) }),
      });
      expect(commitWords(record)).toContain(asked.derivation === 'ego' ? ' and its 2 neighbours ' : ` and ${days.length - 1} more node${days.length > 2 ? 's' : ''} `);
      expect(((await session.selectedRows('ties')) as readonly { readonly tie: unknown }[]).map((row) => Number(row.tie)), JSON.stringify(asked)).toEqual(kept);
    }
  });
});

describe('an edge whose end is a `Date` of another kind', () => {
  it('is refused in words, and never left out as if the node had no such edge', async () => {
    class ZonedDate extends Date {}
    const dashboard = await open({ rows: [{ from: new ZonedDate(day(1)), to: 'mid' }, { from: 'mid', to: day(2) }] }, 'memory');
    const refused = await dashboard.createSession().dispatch({ verb: 'select', viewId: 'chain', field: 'from', seed: 'mid', walk: { derivation: 'component' }, cause: by });
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).toContain("a node's id is one plain value, and the walk reached one that is not");
  });
});
