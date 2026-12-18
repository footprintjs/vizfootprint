import { afterEach, expect, expectTypeOf, it, vi } from 'vitest';
import * as driver from '../data/duckdbConnection.js';
import { fakeSqlBackend } from '../data/sqlConnection.coverage.helpers.js';
import { reject, type DataProvider, type RejectionReason } from '../data/index.js';
import { buildDashboardAsync } from './index.js';

afterEach(() => vi.restoreAllMocks());

it('distinguishes a busy dashboard from a failed driver or missing table without dispatching a retry', async () => {
  const database = fakeSqlBackend();
  vi.spyOn(driver, 'openDuckDB').mockResolvedValue(database);
  const rows = [{ id: 'a' }];
  const dashboard = await buildDashboardAsync({
    actors: { view: { actor: 'user' } },
    data: { a: { engine: 'wasm', rows }, b: { engine: 'wasm', rows } },
  }, { wasmLimits: { maxConcurrentOperations: 1 } });
  const session = dashboard.createSession();
  let release!: () => void, started!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const active = new Promise<void>(resolve => { started = resolve; });
  const query = database.query;
  const calls = vi.spyOn(database, 'query').mockImplementationOnce(async sql => {
    started();
    await gate;
    return query(sql);
  });
  try {
    const held = session.viewQuery({ table: 'a' });
    await active;
    const busy = { ok: false, reason: 'engine', engineReason: 'backend-busy' };
    const read = await session.viewQuery({ table: 'b' });
    const found = await session.findInView({ table: 'b', text: 'a', from: 0, direction: 'forward' });
    expect(read).toMatchObject(busy);
    expect(found).toMatchObject(busy);
    if (!read.ok && !found.ok) {
      expectTypeOf(read.engineReason).toEqualTypeOf<RejectionReason | undefined>();
      expectTypeOf(found.engineReason).toEqualTypeOf<RejectionReason | undefined>();
    }
    expect(await session.viewQuery({ table: 'missing' })).toMatchObject({ reason: 'unknown-table' });
    const provider = (session as unknown as { runtime: { providerFor(table: string): DataProvider } }).runtime.providerFor('b');
    expect(await provider.evaluate('b', null, { mode: 'count' })).toMatchObject({ reason: 'backend-busy' });
    expect(await provider.replaceRows!('b', rows)).toMatchObject({ reason: 'backend-busy' });
    const columns = vi.spyOn(provider, 'columns').mockImplementation(async () => reject('wasm', 'columns', 'backend-busy', 'occupied'));
    expect(await session.viewQuery({ table: 'b' })).toMatchObject(busy);
    expect(await session.findInView({ table: 'b', text: 'a', from: 0, direction: 'forward' })).toMatchObject(busy);
    columns.mockRestore();
    expect(calls).toHaveBeenCalledOnce();
    release();
    expect(await held).toMatchObject({ ok: true, rows });
    calls.mockRejectedValueOnce(new Error('DuckDB maxConcurrentOperations (1) reached'));
    expect(await session.viewQuery({ table: 'b' })).toMatchObject({ ok: false, engineReason: 'no-backend-connection' });
    expect(await session.viewQuery({ table: 'b' })).toMatchObject({ ok: true, rows });
    expect(database.closed()).toBe(false);
  } finally {
    release();
    await dashboard.close();
  }
});
