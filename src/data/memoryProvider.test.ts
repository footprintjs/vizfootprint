import { describe, it, expect } from 'vitest';
import { memoryProvider } from './memoryProvider.js';
import { isRejection } from './types.js';
import type { Row } from './types.js';

const SAMPLE: Row[] = [
  { category: 'Data', amount: 15, active: true },
  { category: 'Analytics', amount: 25, active: false },
  { category: 'Data', amount: 5, active: true },
];

describe('memoryProvider — single-table construction (bare array, default table name)', () => {
  it('reports the default table name and inferred columns', async () => {
    const p = memoryProvider(SAMPLE);
    expect(p.engine).toBe('memory');
    expect(await p.tables()).toEqual(['data']);
    const cols = await p.columns('data');
    expect(isRejection(cols)).toBe(false);
    expect(cols).toEqual([
      { name: 'category', type: 'string' },
      { name: 'amount', type: 'number' },
      { name: 'active', type: 'boolean' },
    ]);
  });

  it('honors a custom tableName', async () => {
    const p = memoryProvider(SAMPLE, { tableName: 'events' });
    expect(await p.tables()).toEqual(['events']);
  });

  it('capabilities are honest: canEvaluateSQL is false, canMaterialize is true, and it can sort, find AND re-land', () => {
    const p = memoryProvider(SAMPLE);
    expect(p.capabilities).toEqual({ canEvaluateSQL: false, canMaterialize: true, canSort: true, canFind: true, canReland: true });
  });
});

describe('memoryProvider — multi-table construction (named map)', () => {
  it('exposes each table independently', async () => {
    const p = memoryProvider({
      views: [{ viewId: 'A', actor: 'user' }],
      brushes: [{ amount: 15 }, { amount: 25 }],
    });
    expect(await p.tables()).toEqual(['views', 'brushes']);
    expect(await p.columns('views')).toEqual([
      { name: 'viewId', type: 'string' },
      { name: 'actor', type: 'string' },
    ]);
  });
});

describe('memoryProvider — evaluate()', () => {
  it('point clause filters rows and returns the resolved sql', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', { kind: 'point', field: 'category', value: 'Data' });
    expect(isRejection(result)).toBe(false);
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.sql).toBe('("category" IN (\'Data\'))');
    expect(result.count).toBe(2);
    expect(result.rows).toEqual([SAMPLE[0], SAMPLE[2]]);
  });

  it('interval clause is inclusive on both ends', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', { kind: 'interval', field: 'amount', value: [5, 15] });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.sql).toBe('("amount" BETWEEN 5 AND 15)');
    expect(result.count).toBe(2);
  });

  it('null clause (no filter) returns every row', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', null);
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.count).toBe(3);
    expect(result.sql).toBe('null');
  });

  it('a DATE interval (ISO-8601 string bounds) filters string-date rows end to end — both layouts', async () => {
    const dated: Row[] = [
      { id: 'a', date: '2026-04-01' },
      { id: 'b', date: '2026-04-15' },
      { id: 'c', date: '2026-05-20' },
    ];
    for (const layout of ['row', 'column'] as const) {
      const p = memoryProvider(dated, { layout });
      const result = await p.evaluate('data', { kind: 'interval', field: 'date', value: ['2026-04-01', '2026-04-30'] });
      if (isRejection(result)) throw new Error('unreachable');
      // the moments of the two ends against each cell's moment — never its text — in nanoseconds for a TIMESTAMP_NS column, whole microseconds for every other
      expect(result.sql.startsWith(`(CASE typeof("date") WHEN 'TIMESTAMP_NS' THEN ((CASE WHEN isfinite(TRY_CAST("date" AS TIMESTAMP_NS)) THEN epoch_ns(TRY_CAST("date" AS TIMESTAMP_NS)) END) BETWEEN 1775001600000000000 AND 1777507200000000000) ELSE ((CASE typeof("date") WHEN 'VARCHAR' THEN (CASE WHEN regexp_full_match(CAST("date" AS VARCHAR), `)).toBe(true);
      expect(result.sql.endsWith(` BETWEEN 1775001600000000 AND 1777507200000000) END)`)).toBe(true);
      expect(result.count).toBe(2);
      expect(result.rows?.map((r) => r['id'])).toEqual(['a', 'b']);
    }
  });

  it('mode: "count" omits rows entirely', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', { kind: 'point', field: 'category', value: 'Data' }, { mode: 'count' });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.count).toBe(2);
    expect(result.rows).toBeUndefined();
  });

  it('a column projection narrows the returned row shape', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', null, { columns: ['category'] });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.rows).toEqual([{ category: 'Data' }, { category: 'Analytics' }, { category: 'Data' }]);
  });

  it('a projection naming a column the table does not have is REFUSED, not answered with an empty key', async () => {
    // The one law both engines keep (src/data/README.md). This engine used to
    // answer `{ nope: undefined }` — a column that does not exist, reported as a
    // column with no value in it, which is the shape a real absent value has.
    const p = memoryProvider(SAMPLE);
    expect(await p.evaluate('data', null, { columns: ['category', 'nope'] })).toMatchObject({
      ok: false,
      engine: 'memory',
      reason: 'unknown-column',
      detail: 'table "data" has no column "nope" to return',
    });
    // …in count mode too, where the projection is ignored: a typo is a typo whichever mode asks
    expect(await p.evaluate('data', null, { columns: ['nope'], mode: 'count' })).toMatchObject({ reason: 'unknown-column' });
  });

  it('a sort key the projection DROPS is legal — the order is about which rows come first, not which columns come back', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', null, { columns: ['category'], sort: [{ field: 'amount', dir: 'desc' }] });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.rows).toEqual([{ category: 'Analytics' }, { category: 'Data' }, { category: 'Data' }]);
  });

  it('a limit caps the returned rows without changing count', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', null, { limit: 1 });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.count).toBe(3);
    expect(result.rows).toHaveLength(1);
  });

  it('unknown table is a typed rejection, never a silent empty result', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('nope', null);
    expect(isRejection(result)).toBe(true);
    if (!isRejection(result)) throw new Error('unreachable');
    expect(result).toEqual({
      ok: false,
      engine: 'memory',
      operation: 'evaluate',
      reason: 'unknown-table',
      detail: 'no such table "nope"',
    });
  });

  it('unknown column is a typed rejection (an unknown WHERE column would error in real SQL too)', async () => {
    const p = memoryProvider(SAMPLE);
    const result = await p.evaluate('data', { kind: 'point', field: 'nope', value: 1 });
    expect(isRejection(result)).toBe(true);
    if (!isRejection(result)) throw new Error('unreachable');
    expect(result.reason).toBe('unknown-column');
  });
});

describe('memoryProvider — the neighbourhood clause over an edges table (packet 5)', () => {
  const EDGES: Row[] = [
    { id: 'e1', from: 'Lyme', to: 'Zika', weight: 4 },
    { id: 'e2', from: 'Zika', to: 'Mumps', weight: 9 },
    { id: 'e3', from: 'Mumps', to: 'Rabies', weight: 2 },
    { id: 'e4', from: 'Ebola', to: 'Rabies', weight: 7 },
  ];

  it('answers the ties INSIDE the walked set — both endpoints — and resolves the AND of two IN-lists as its sql', async () => {
    const p = memoryProvider({ edges: EDGES });
    const result = await p.evaluate('edges', { kind: 'neighbourhood', fields: ['from', 'to'], ids: ['Zika', 'Lyme', 'Mumps'] });
    if (isRejection(result)) throw new Error('unreachable');
    // e3 (Mumps→Rabies) leaves the set: a neighbour's tie to a stranger is one hop past the walk
    expect(result.rows?.map((r) => r['id'])).toEqual(['e1', 'e2']);
    expect(result.count).toBe(2);
    expect(result.sql).toBe(`(("from" IN ('Zika', 'Lyme', 'Mumps')) AND ("to" IN ('Zika', 'Lyme', 'Mumps')))`);
  });

  it('an empty walked set keeps nothing, and says so with an always-false predicate', async () => {
    const p = memoryProvider({ edges: EDGES });
    const result = await p.evaluate('edges', { kind: 'neighbourhood', fields: ['from', 'to'], ids: [] });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.count).toBe(0);
    expect(result.sql).toBe('(FALSE)');
  });

  it('both endpoint columns must exist — an unknown one is the same typed rejection any clause field gets', async () => {
    const p = memoryProvider({ edges: EDGES });
    const result = await p.evaluate('edges', { kind: 'neighbourhood', fields: ['from', 'nope'], ids: ['Lyme'] });
    expect(isRejection(result)).toBe(true);
    if (!isRejection(result)) throw new Error('unreachable');
    expect(result.reason).toBe('unknown-column');
  });

  it('a clause LIST is its AND: the neighbourhood narrowed by an interval on the same table', async () => {
    const p = memoryProvider({ edges: EDGES });
    const result = await p.evaluate('edges', [
      { kind: 'neighbourhood', fields: ['from', 'to'], ids: ['Zika', 'Lyme', 'Mumps'] },
      { kind: 'interval', field: 'weight', value: [5, null] },
    ]);
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.rows?.map((r) => r['id'])).toEqual(['e2']);
  });
});

describe('memoryProvider — materializeColumn (R11 landing spot)', () => {
  it('lands a new column, which then appears in columns() and is filterable', async () => {
    const p = memoryProvider(SAMPLE);
    const res = await p.materializeColumn('data', 'cluster_id', [1, 2, 1]);
    expect(res).toEqual({ ok: true });

    const cols = await p.columns('data');
    expect(cols).toContainEqual({ name: 'cluster_id', type: 'number' });

    const evald = await p.evaluate('data', { kind: 'point', field: 'cluster_id', value: 1 });
    if (isRejection(evald)) throw new Error('unreachable');
    expect(evald.count).toBe(2);
  });

  it('a row-count mismatch is a typed rejection, not a truncated/padded write', async () => {
    const p = memoryProvider(SAMPLE);
    const res = await p.materializeColumn('data', 'cluster_id', [1, 2]);
    expect(isRejection(res)).toBe(true);
    if (!isRejection(res)) throw new Error('unreachable');
    expect(res.reason).toBe('row-count-mismatch');
    // and it must NOT have partially landed
    expect(await p.columns('data')).not.toContainEqual(
      expect.objectContaining({ name: 'cluster_id' }),
    );
  });

  it('materializing on an unknown table is a typed rejection', async () => {
    const p = memoryProvider(SAMPLE);
    const res = await p.materializeColumn('nope', 'x', []);
    expect(isRejection(res)).toBe(true);
    if (!isRejection(res)) throw new Error('unreachable');
    expect(res.reason).toBe('unknown-table');
  });

  it('never mutates the caller-supplied row objects (row layout aliasing)', async () => {
    const local: Row[] = [{ x: 1 }, { x: 2 }];
    const p = memoryProvider(local, { layout: 'row' });
    await p.materializeColumn('data', 'y', [10, 20]);
    expect(local).toEqual([{ x: 1 }, { x: 2 }]); // untouched
    const cols = await p.columns('data');
    expect(cols).toContainEqual({ name: 'y', type: 'number' });
  });
});

describe('memoryProvider — CSV text input', () => {
  it('parses and types CSV the same way an object-array input would', async () => {
    const csv = 'category,amount,active\nData,15,true\nAnalytics,25,false\nData,5,true\n';
    const p = memoryProvider(csv);
    expect(await p.columns('data')).toEqual([
      { name: 'category', type: 'string' },
      { name: 'amount', type: 'number' },
      { name: 'active', type: 'boolean' },
    ]);
    const result = await p.evaluate('data', { kind: 'interval', field: 'amount', value: [5, 15] });
    if (isRejection(result)) throw new Error('unreachable');
    expect(result.count).toBe(2);
  });
});

describe('memoryProvider — row vs column layout produce identical public results', () => {
  it('evaluate() agrees byte-for-byte on sql/count/rows across layouts', async () => {
    const rowP = memoryProvider(SAMPLE, { layout: 'row' });
    const colP = memoryProvider(SAMPLE, { layout: 'column' });
    const clause = { kind: 'point' as const, field: 'category', value: 'Data' };

    const rowResult = await rowP.evaluate('data', clause);
    const colResult = await colP.evaluate('data', clause);
    expect(isRejection(rowResult)).toBe(false);
    expect(isRejection(colResult)).toBe(false);
    expect(rowResult).toEqual(colResult);
  });

  it('columns() agrees across layouts', async () => {
    const rowP = memoryProvider(SAMPLE, { layout: 'row' });
    const colP = memoryProvider(SAMPLE, { layout: 'column' });
    expect(await rowP.columns('data')).toEqual(await colP.columns('data'));
  });

  it('materializeColumn() then evaluate() agrees across layouts', async () => {
    const rowP = memoryProvider(SAMPLE, { layout: 'row' });
    const colP = memoryProvider(SAMPLE, { layout: 'column' });
    await rowP.materializeColumn('data', 'cluster_id', [1, 2, 1]);
    await colP.materializeColumn('data', 'cluster_id', [1, 2, 1]);
    const clause = { kind: 'point' as const, field: 'cluster_id', value: 1 };
    expect(await rowP.evaluate('data', clause)).toEqual(await colP.evaluate('data', clause));
  });
});
