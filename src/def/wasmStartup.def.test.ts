/**
 * Case | Before | After
 * Browser startup fails, async | refused rows | memory rows and one reason
 * Browser startup fails, sync | first read refused | first read succeeds, live engine info changes
 * Startup succeeds | wasm rows | same rows, engine and notes
 * Host refuses a connection, or SQL cannot load a table | refusal | same refusal
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, type DashboardDef } from './index.js';
import { wasmBackend, wasmRowBytes } from './wasmBackend.js';
import { DuckDBStartupError } from '../data/duckdbStartupError.js';
import { duckdbConnection } from '../data/index.js';

const definition = (): DashboardDef => ({
  meta: { title: 'Startup' },
  actors: { grid: { actor: 'user', label: 'Grid' } },
  data: {
    cases: { engine: 'wasm', rows: [{ id: 4 }, { id: 7 }], layout: 'column' },
    totals: { engine: 'wasm', csv: 'id\n9' },
    other: { rows: [{ id: 3 }] },
  },
});

// Asking for the real browser adapter in Node exercises its failed startup without a network worker.
const unavailable = () => duckdbConnection({ host: 'browser', bundles: {
  mvp: { mainModule: '/unused.wasm', mainWorker: 'relative-worker.js' },
  eh: { mainModule: '/unused.wasm', mainWorker: 'relative-worker.js' },
} });

describe.each([['sync', buildDashboard], ['async', buildDashboardAsync]] as const)('%s dashboard startup', (door, build) => {
  it('serves each affected table and records the startup cause once', async () => {
    const dashboard = await build(definition(), { openSqlConnection: unavailable() });
    const earlier = dashboard.engines;
    const session = dashboard.createSession();
    if (door === 'sync') expect(earlier.cases).toBe('wasm');
    const [rows, csv] = await Promise.all(['cases', 'totals'].map(table => session.viewQuery({ table, columns: ['id'] })));
    expect(rows).toMatchObject({ ok: true, count: 2, rows: [{ id: 4 }, { id: 7 }] });
    expect(csv).toMatchObject({ ok: true, count: 1 });
    expect(dashboard.engines).toEqual({ cases: 'memory', totals: 'memory', other: 'memory' });
    expect((await session.overview()).engines).toEqual(dashboard.engines);
    expect(dashboard.notes).toHaveLength(1);
    expect(dashboard.notes[0]).toMatch(/memory.*DuckDB-WASM.*absolute URL/);
    expect(Object.isFrozen(dashboard.notes)).toBe(true);
    expect(Object.isFrozen(dashboard.engines)).toBe(true);
    if (door === 'sync') expect(earlier.cases).toBe('wasm');
    await dashboard.close();
  });
});


it('retains one memory table for reads, write-back and refresh after a startup failure', async () => {
  const backend = wasmBackend(async () => { throw new DuckDBStartupError('worker unavailable'); });
  const provider = backend.provider('cases', wasmRowBytes([{ id: 4 }]));
  expect(await provider.tables()).toEqual(['cases']);
  expect(provider.capabilities.canMaterialize).toBe(false);
  await provider.columns('cases');
  expect(provider.engine).toBe('memory');
  expect(provider.capabilities.canMaterialize).toBe(true);
  expect(await provider.materializeColumn('cases', 'result', [8])).toMatchObject({ ok: true });
  expect(await provider.evaluate('cases', null, { columns: ['result'] })).toMatchObject({ rows: [{ result: 8 }] });
  expect(await provider.replaceRows!('cases', [{ id: 'new' }])).toMatchObject({ ok: true });
  expect(await provider.find!('cases', null, { columns: ['id'], text: 'new', from: 0, direction: 'forward' })).toMatchObject({ position: 0 });
  await backend.close();
});
