// @example Route a calculation by size and compare two measured windows.
// Run after npm run build with Node 22.16+ or 24: node examples/measure-data.mjs
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import {
  calculateMeasure, compareMeasures, createArrayProfileProvider, DEFAULT_ENGINE_THRESHOLDS,
  profileMeasureAdapter, sqlMeasureAdapter,
} from 'vizfootprint/data';

const current = {
  source: { id: 'requests', version: 'window-2' }, selectionRef: 'read',
  field: 'duration', unit: 'ms', grain: 'one request', statistic: 'mean',
  window: { startMs: 60_000, endMs: 120_000 },
};
const previous = {
  ...current, source: { id: 'requests', version: 'window-1' },
  window: { startMs: 0, endMs: 60_000 },
};

// These two authorized fixtures are already filtered to their stated windows.
const rows = [{ duration: 10 }, { duration: 20 }, { duration: null }];
const small = createArrayProfileProvider({
  source: current.source, grain: current.grain, table: 'requests',
  columns: [{ name: 'duration', type: 'number', role: 'measure', unit: 'ms', meaning: 'Elapsed time' }],
}, rows);
const now = await calculateMeasure(current, {
  stats: { rowCountEstimate: rows.length }, adapters: { memory: profileMeasureAdapter(small, current) },
});

// In a service, keep this code, the database and the scope check on the server.
const db = new DatabaseSync(':memory:');
try {
  db.exec(`CREATE VIEW previous_reads AS WITH RECURSIVE ids(i) AS (
    VALUES(1) UNION ALL SELECT i + 1 FROM ids WHERE i < 600000
  ) SELECT 8 + 4 * (i % 2) AS duration FROM ids`);
  const connection = { query: async sql => db.prepare(sql).all() };
  const then = await calculateMeasure(previous, {
    stats: { rowCountEstimate: 600_000 },
    thresholds: { ...DEFAULT_ENGINE_THRESHOLDS, maxWasmRows: 500_000 },
    adapters: { server: sqlMeasureAdapter(connection, previous, 'previous_reads') },
  });
  const result = compareMeasures(now, then);
  assert.equal(now.engine, 'memory');
  assert.equal(now.known, 2);
  assert.equal(then.engine, 'server');
  assert.equal(then.known, 600_000);
  assert.equal(result.kind, 'history');
  assert.equal(result.difference, 5);
  assert.equal(result.ratio, 1.5);
  assert.equal(result.percentChange, 50);
  console.log(JSON.stringify(result));
} finally {
  db.close();
}
