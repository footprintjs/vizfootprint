import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { countRegions, duckdbConnection, memoryRegionAdapter, sqlRegionAdapter } from 'vizfootprint/data';

// All sizes are multiples of 100. The zero bucket is deliberately unlocated.
function fixture(rows) {
  const codes = Array.from({ length: 100 }, (_, i) => i ? String(i) : null);
  const scope = { source: { id: 'synthetic', version: String(rows) }, key: 'id', field: 'area', selectionRef: 'all' };
  const expected = { query: scope, complete: true, total: rows, unlocated: rows / 100,
    data: codes.slice(1).sort().map(region => ({ region, value: rows / 100 })) };
  const sql = `SELECT CAST(i AS VARCHAR) AS id, CAST(NULLIF(i % 100, 0) AS VARCHAR) AS area`;
  return { scope, expected, sql, records: Array.from({ length: rows }, (_, i) => ({ id: String(i), area: codes[i % 100] })) };
}

export async function counts(rows, sample) {
  const { scope, expected, sql, records } = fixture(rows);
  const sqlite = new DatabaseSync(':memory:');
  let db;
  try {
    db = await duckdbConnection()();
    await db.query(`CREATE TABLE points AS ${sql} FROM range(${rows}) t(i)`);
    sqlite.exec(`CREATE TABLE points AS WITH RECURSIVE series(i) AS
      (SELECT 0 UNION ALL SELECT i + 1 FROM series WHERE i + 1 < ${rows}) ${sql} FROM series`);
    const host = { query: async statement => sqlite.prepare(statement).all() };
    const adapters = {
      memory: memoryRegionAdapter(scope, () => records, rows),
      wasm: sqlRegionAdapter(db, scope, 'points'),
      server: sqlRegionAdapter(host, scope, 'points'),
    };
    // The default automatic route runs first. Compare every engine on the
    // same authorized population by explicitly requesting it for timing.
    const automatic = await countRegions(scope, { adapters, stats: { rowCountEstimate: rows } });
    assert.deepEqual(automatic, { ...expected, engine: automatic.engine });
    const timings = {};
    for (const engine of Object.keys(adapters)) {
      const run = () => countRegions(scope, { adapters, engine });
      timings[engine] = await sample(run, result => assert.deepEqual(result, { ...expected, engine }));
    }
    return { rows, auto: automatic.engine, groups: automatic.data.length, unlocated: automatic.unlocated,
      chartDataBytes: Buffer.byteLength(JSON.stringify(automatic.data)), timings };
  } finally {
    sqlite.close();
    await db?.close?.();
  }
}
