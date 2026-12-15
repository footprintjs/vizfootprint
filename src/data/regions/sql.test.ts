import { DatabaseSync } from 'node:sqlite';
import { expect, it, vi } from 'vitest';
import { duckdbConnection } from '../duckdbConnection.js';
import type { SqlConnection } from '../sqlConnection.js';
import { countRegions } from './count.js';
import { memoryRegionAdapter } from './memory.js';
import { sqlRegionAdapter } from './sql.js';

const query = { source: { id: 'points', version: 'v1' }, key: 'id', field: 'area', selectionRef: 'north' };
const selected = [
  { id: 'p1', area: 'B' }, { id: 'p1', area: 'B' }, { id: 'p2', area: 'A' },
  { id: 'p3', area: null }, { id: 'p3', area: null }, { id: 'p4', area: 'A' },
];

it('counts a million rows on DuckDB-WASM and only returns grouped measurements', async () => {
  const db = await duckdbConnection()();
  try {
    await db.query(`CREATE VIEW "group""view" AS SELECT CAST(i AS VARCHAR) AS "point""id",
      CASE WHEN i % 4 = 0 THEN NULL WHEN i % 4 = 1 THEN 'B' ELSE 'A' END AS "ar""ea"
      FROM range(1000000) t(i)`);
    const scope = { ...query, key: 'point"id', field: 'ar"ea' };
    const ask = vi.fn((sql: string) => db.query(sql));
    const memory = memoryRegionAdapter(scope, () => { throw new Error('unexpected row read'); });
    const wasm = sqlRegionAdapter({ query: ask }, scope, 'group"view');
    expect(ask).not.toHaveBeenCalled();
    expect(await countRegions(scope, { adapters: { memory, wasm }, stats: { rowCountEstimate: 1_000_000 } }))
      .toEqual({ query: scope, complete: true, engine: 'wasm', total: 1_000_000, unlocated: 250_000,
        data: [{ region: 'A', value: 500_000 }, { region: 'B', value: 250_000 }] });
    expect(ask).toHaveBeenCalledOnce();
    const groups = await ask.mock.results[0]!.value;
    expect(groups).toHaveLength(3);
    for (const row of groups) expect(row).not.toHaveProperty(scope.key);
  } finally { await db.close?.(); }
});

it('agrees across SQLite, DuckDB-WASM and memory on unique keys, NULLs, bad IDs and conflicts', async () => {
  const wasm = await duckdbConnection()();
  const db = new DatabaseSync(':memory:');
  const server: SqlConnection = { query: async sql => db.prepare(sql).all() };
  try {
    const actual = memoryRegionAdapter(query, () => selected).count(query);
    expect(actual).toEqual({ query, total: 4, unlocated: 1, complete: true,
      data: [{ region: 'A', value: 2 }, { region: 'B', value: 1 }] });
    const tuples = selected.map(({ id, area }) => `('${id}', ${area === null ? 'NULL' : `'${area}'`})`).join(', ');
    for (const [connection, engine] of [[server, 'server'], [wasm, 'wasm']] as const) {
      const create = async (sql: string) => {
        if (engine === 'server') db.exec(sql);
        else await connection.query(sql);
      };
      await create(`CREATE VIEW points AS SELECT * FROM (WITH source(id, area) AS (VALUES ${tuples}) SELECT * FROM source)`);
      const adapter = sqlRegionAdapter(connection, query, 'points');
      expect(await countRegions(query, { adapters: { [engine]: adapter }, engine })).toEqual({ ...actual, engine });
      await create('CREATE VIEW grouped AS SELECT * FROM points');
      expect(await sqlRegionAdapter(connection, query, 'grouped').count(query)).toEqual(actual);
      await create('CREATE VIEW empty_points AS SELECT * FROM points WHERE 1 = 0');
      expect(await sqlRegionAdapter(connection, query, 'empty_points').count(query))
        .toMatchObject({ data: [], total: 0, unlocated: 0 });
      for (const id of ['NULL', '123', "''", "'\t'", "'\u00a0'", `'${'x'.repeat(4097)}'`]) {
        await create(`CREATE VIEW bad AS SELECT ${id} AS id, 'A' AS area`);
        await expect(sqlRegionAdapter(connection, query, 'bad').count(query)).rejects.toThrow();
        await create('DROP VIEW bad');
      }
      for (const area of ["'B'", 'NULL']) {
        await create(`CREATE VIEW conflict AS SELECT 'p' AS id, 'A' AS area UNION ALL SELECT 'p', ${area}`);
        await expect(sqlRegionAdapter(connection, query, 'conflict').count(query)).rejects.toThrow(/conflicting/);
        await create('DROP VIEW conflict');
      }
    }
  } finally {
    db.close();
    await wasm.close?.();
  }
});

it('refuses a stale scope, unprintable SQL names and cancellation before using the rows', async () => {
  const controller = new AbortController();
  const ask = vi.fn(async () => { controller.abort(new Error('cancelled')); return []; });
  const adapter = sqlRegionAdapter({ query: ask }, query, 'p');
  expect(() => sqlRegionAdapter({ query: ask }, query, 'bad\0name')).toThrow();
  await expect(adapter.count({ ...query, key: 'mutated' })).rejects.toThrow();
  expect(ask).not.toHaveBeenCalled();
  await expect(adapter.count(query, controller.signal)).rejects.toThrow('cancelled');
  await expect(adapter.count(query, controller.signal)).rejects.toThrow('cancelled');
  expect(ask).toHaveBeenCalledOnce();
});

it('rejects a malformed count or a repeated NULL group in an adapter reply', async () => {
  const row = { region: null, value: 3, conflict: 0, size: 1 };
  const partial = { ...row, size: 2 };
  const empty = { region: null, value: null, conflict: null, size: 0 };
  for (const rows of [[], [{}], [partial], [partial, partial], [{ ...row, value: '3' }], [{ ...row, value: 0 }],
    [{ ...row, size: 0 }], [{ ...empty, region: 'A' }], [{ ...empty, conflict: 1 }]]) {
    await expect(sqlRegionAdapter({ query: async () => rows }, query, 'points').count(query)).rejects.toThrow();
  }
});
