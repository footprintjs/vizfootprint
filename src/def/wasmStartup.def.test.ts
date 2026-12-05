/**
 * Case | Before | After
 * Browser startup fails, async | refused rows | memory rows and one reason
 * Browser startup fails, sync | first read refused | first read succeeds, live engine info changes
 * Startup succeeds | wasm rows | same rows, engine and notes
 * Host refuses a connection, or SQL cannot load a table | refusal | same refusal
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard, buildDashboardAsync, type DashboardDef, type SourceAdapter } from './index.js';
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

const hostTable: DashboardDef = {
  actors: { grid: { actor: 'user' } },
  data: { cases: { engine: 'wasm', key: 'id', source: { via: 'host', format: 'rows', at: { id: 'store-1' } } } },
};

it.each(['wasm', 'memory'] as const)('serves and refreshes the host adapter’s versioned rows on %s', async (engine) => {
  let version = 'first';
  const reads: (string | undefined)[] = [];
  const adapter: SourceAdapter = {
    via: 'host',
    async open(declaration) {
      expect(declaration.at).toEqual({ id: 'store-1' });
      return {
        capabilities: { live: false, pushdown: false },
        async snapshot(options) {
          reads.push(options?.sinceVersion);
          return options?.sinceVersion === version ? { unchanged: true, version }
            : { rows: [{ id: version }], version, retrievedAt: '2026-01-01T00:00:00Z' };
        },
        async close() {},
      };
    },
  };
  const dashboard = await buildDashboardAsync(hostTable, {
    sources: [adapter], ...(engine === 'memory' ? { openSqlConnection: unavailable() } : {}),
  });
  try {
    const session = dashboard.createSession({ as: 'user' });
    const query = { table: 'cases', columns: ['id'] };
    const read = () => session.viewQuery(query);
    expect(dashboard.engines).toEqual({ cases: engine });
    expect((await session.overview()).engines).toEqual(dashboard.engines);
    expect(dashboard.notes).toEqual(engine === 'memory' ? [expect.stringMatching(/memory.*"cases".*DuckDB-WASM.*absolute URL/)] : []);
    expect(await read()).toMatchObject({ ok: true, rows: [{ id: 'first' }] });
    expect(dashboard.sources.cases).toMatchObject({ via: 'host', version: 'first' });
    const pick = await session.dispatch({ verb: 'select', viewId: 'grid', field: 'id', value: 'first',
      cause: { requestedBy: 'user', computedBy: 'user' } });
    expect(pick.ok && pick.commit?.data).toEqual({ cases: 'first' });
    expect((await dashboard.refresh()).tables.cases).toEqual({ unchanged: true, version: 'first' });
    version = 'next';
    expect((await dashboard.refresh()).tables.cases).toMatchObject({ changed: true, from: 'first', to: 'next' });
    expect(await read()).toMatchObject({ ok: true, rows: [] }); // the earlier selection still filters this session
    expect(await dashboard.createSession().viewQuery(query)).toMatchObject({ ok: true, rows: [{ id: 'next' }] });
    expect(dashboard.sources.cases).toMatchObject({ via: 'host', version: 'next' });
    expect(dashboard.journal().at(-1)?.tables.cases).toMatchObject({ from: 'first', to: 'next' });
    expect(pick.ok && pick.commit?.data).toEqual({ cases: 'first' });
    expect(reads).toEqual([undefined, 'first', 'first']);
  } finally {
    await dashboard.close();
  }
});

it('refuses an unavailable host carrier before attempting DuckDB startup', async () => {
  let opens = 0;
  await expect(buildDashboardAsync(hostTable, {
    openSqlConnection: async () => { opens++; return unavailable()(); },
  })).rejects.toMatchObject({ reason: 'no-adapter' });
  expect(opens).toBe(0);
});
