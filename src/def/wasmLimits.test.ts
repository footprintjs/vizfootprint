import { afterEach, describe, expect, it, vi } from 'vitest';
import * as driver from '../data/duckdbConnection.js';
import { DuckDBStartupError } from '../data/duckdbStartupError.js';
import { fakeSqlBackend } from '../data/sqlConnection.coverage.helpers.js';
import { buildDashboard, buildDashboardAsync, DashboardDefError, type DashboardDef, type DashboardRuntime, type WasmLimits } from './index.js';
import { ownedWasm } from './ownedWasm.js';
import { wasmBackend, wasmRowBytes } from './wasmBackend.js';
import { admitFallback, wasmLimits } from './wasmLimits.js';

const rows = [{ id: '😀' }, { id: 'é' }];
const csv = 'id\nあ';
const total = new TextEncoder().encode(JSON.stringify(rows) + csv).length;
const def = (): DashboardDef => ({
  actors: { view: { actor: 'user' } },
  data: { a: { rows, engine: 'wasm' }, b: { csv, engine: 'wasm' }, c: { rows: [{ id: 'ok' }] } },
});
const unavailable = async (): Promise<never> => { throw new DuckDBStartupError('worker blocked'); };
const stuck = () => new Promise<never>(() => {});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe.each([buildDashboard, buildDashboardAsync])('startup fallback on %s', build => {
  it('charges UTF-8 across CSV and both rows exactly once, including brackets and commas', async () => {
    for (const maxFallbackBytes of [total, total - 1, 0]) {
      const dashboard = await build(def(), { openSqlConnection: unavailable, wasmLimits: { maxFallbackBytes } });
      const session = dashboard.createSession();
      const answers = await Promise.all(['a', 'b', 'c'].map(table => session.viewQuery({ table, columns: ['id'] })));
      expect(dashboard.notes).toHaveLength(1);
      if (maxFallbackBytes === total) {
        expect(answers).toMatchObject([{ ok: true, rows }, { ok: true, rows: [{ id: 'あ' }] }, { ok: true }]);
        expect(dashboard.engines).toEqual({ a: 'memory', b: 'memory', c: 'memory' });
      } else {
        expect(answers).toMatchObject([{ ok: false }, { ok: false }, { ok: true }]);
        expect(JSON.stringify(answers[0])).toContain('maxFallbackBytes');
        expect(dashboard.engines).toEqual({ a: 'wasm', b: 'wasm', c: 'memory' });
        expect(dashboard.notes[0]).toMatch(/worker blocked.*Refused memory fallback.*maxFallbackBytes/);
        expect((await session.overview()).engines).toEqual(dashboard.engines);
      }
      await dashboard.close();
    }
  });
});

it('refuses malformed policies before opening the database', async () => {
  const openSqlConnection = vi.fn(unavailable);
  for (const invalid of [
    null, [], '1', { maxFallbackByte: 100 }, { maxFallbackBytes: -1 }, { maxConcurrentOperations: 0 },
    { startupTimeoutMs: NaN }, { operationTimeoutMs: 0.1 }, { operationTimeoutMs: 2 ** 31 },
  ]) {
    const options = { openSqlConnection, wasmLimits: invalid as WasmLimits };
    expect(() => buildDashboard(def(), options)).toThrow(DashboardDefError);
    await expect(buildDashboardAsync(def(), options)).rejects.toThrow(/wasmLimits/);
  }
  expect(openSqlConnection).not.toHaveBeenCalled();
  expect(wasmLimits({ maxFallbackBytes: undefined })).toMatchObject({ maxFallbackBytes: 64 * 1024 * 1024, startupTimeoutMs: 20_000 });
});

it('measures incrementally, rejects custom serializers and retains only counted rows', async () => {
  const text = 'a'.repeat(16_383) + '😀';
  const input = new Map([['a', { kind: 'csv', text } as const]]);
  expect(admitFallback(input, 16_387)).toEqual(input);
  expect(() => admitFallback(input, 16_384)).toThrow('maxFallbackBytes');
  expect(() => admitFallback(input, 10)).toThrow('maxFallbackBytes');
  const disguises = [{ id: 'a'.repeat(200), toJSON: () => ({}) }];
  expect(() => admitFallback(new Map([['a', wasmRowBytes(disguises).data]]), 40)).toThrow('custom row serializer');
  const limit = { maxFallbackBytes: total };
  const backend = wasmBackend(unavailable, undefined, limit);
  const mutable = [{ id: 1 }];
  const provider = backend.provider('a', wasmRowBytes(mutable));
  limit.maxFallbackBytes = 0;
  expect(await backend.settle()).toEqual([{ table: 'a', loaded: true }]);
  mutable.push({ id: 2 });
  expect(await provider.evaluate('a', null)).toMatchObject({ count: 1 });
  expect(await backend.settle()).toEqual([{ table: 'a', loaded: true }]);
  expect(await provider.evaluate('a', null)).toMatchObject({ count: 1 });
});

it('detaches nested values, charges bigint as decimal text and refuses unmeasurable cells', () => {
  const values = ['😀'];
  const snapshot = (id: unknown) => new Map([['a', wasmRowBytes([{ id, values }]).data]]);
  const limit = new TextEncoder().encode(JSON.stringify([{ id: '123', values }])).length;
  expect(() => admitFallback(snapshot(123n), limit - 1)).toThrow('maxFallbackBytes');
  expect(() => admitFallback(snapshot(new Map()), limit)).toThrow('non-JSON cell');
  for (const key of ['extra', '01', '4294967295']) {
    const named = Object.assign([], { [key]: 'x'.repeat(1024) });
    expect(() => admitFallback(snapshot(named), limit)).toThrow('named array property');
  }
  expect(() => admitFallback(snapshot({ ['x'.repeat(1024)]: undefined }), limit)).toThrow('maxFallbackBytes');
  const data = admitFallback(snapshot(123n), limit);
  values.push('later');
  expect(data.get('a')).toEqual({ kind: 'rows', rows: [{ id: 123n, values: ['😀'] }] });
});

it('retries a waiting read in memory when owned startup times out and discards a late handle', async () => {
  vi.useFakeTimers();
  const db = fakeSqlBackend();
  const close = vi.spyOn(db, 'close');
  let release!: () => void;
  const open = vi.spyOn(driver, 'openDuckDB').mockImplementation(() =>
    new Promise(resolve => { release = () => resolve(db); }));
  const dashboard = buildDashboard(def(), { wasmLimits: { startupTimeoutMs: 40, maxFallbackBytes: total } });
  const session = dashboard.createSession();
  const read = (table: string) => session.viewQuery({ table, columns: ['id'] });
  const pending = read('a');
  await vi.advanceTimersByTimeAsync(40);
  expect(await pending).toMatchObject({ ok: true, rows });
  expect(open.mock.calls[0]![1]?.aborted).toBe(true);
  expect(dashboard.engines).toEqual({ a: 'memory', b: 'memory', c: 'memory' });
  expect(dashboard.notes).toEqual([expect.stringMatching(/memory engine.*startup exceeded 40ms/)]);
  release();
  await vi.advanceTimersByTimeAsync(0);
  expect(await read('b')).toMatchObject({ ok: true, rows: [{ id: 'あ' }] });
  expect(open).toHaveBeenCalledOnce();
  await dashboard.close();
  expect(close).toHaveBeenCalledOnce();
  expect(db.landed).toHaveLength(0);
  expect(vi.getTimerCount()).toBe(0);
});

it('refuses an over-budget timeout or explicit close, releasing even a late connection once', async () => {
  vi.useFakeTimers();
  for (const cause of ['timeout', 'close']) {
    const database = fakeSqlBackend();
    const close = vi.spyOn(database, 'close');
    let resume!: () => void;
    const open = vi.fn((signal: AbortSignal) => new Promise<typeof database>(resolve => { resume = () => resolve(database); }));
    const backend = wasmBackend(undefined, open, { startupTimeoutMs: 40, maxFallbackBytes: 0 });
    const provider = backend.provider('a', wasmRowBytes(rows));
    const settling = backend.settle();
    if (cause === 'close') await backend.close();
    else await vi.advanceTimersByTimeAsync(40);
    expect(await settling).toMatchObject([{ failed: expect.stringContaining('closed') }]);
    expect(open.mock.calls[0]![0].aborted).toBe(true);
    if (cause === 'close') expect(backend.startupFailure).toBeUndefined();
    else expect(backend.startupFailure?.refusal).toContain('maxFallbackBytes');
    resume();
    await vi.advanceTimersByTimeAsync(0);
    await backend.close();
    expect(close).toHaveBeenCalledOnce();
    expect(await provider.evaluate('a', null)).toMatchObject({ reason: 'no-backend-connection' });
    expect(database.landed).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  }
});

it('does not start a new database after closing an unread dashboard', async () => {
  const open = vi.spyOn(driver, 'openDuckDB');
  const dashboard = buildDashboard(def());
  await dashboard.close();
  const read = await dashboard.createSession().viewQuery({ table: 'a', columns: ['id'] });
  expect(read.ok).toBe(false);
  expect(open).not.toHaveBeenCalled();
});

it('learns every lazy schema within one SQL slot before the first query can compete for it', async () => {
  const database = fakeSqlBackend();
  const open = vi.spyOn(driver, 'openDuckDB').mockResolvedValue(database);
  const dashboard = buildDashboard(def(), { wasmLimits: { maxConcurrentOperations: 1 } });
  const session = dashboard.createSession();
  const landed = (session as unknown as { runtime: DashboardRuntime }).runtime.landedColumns;
  expect(open).not.toHaveBeenCalled();
  try {
    for (const table of ['a', 'b']) {
      expect(await session.viewQuery({ table, columns: ['id'] })).toMatchObject({ ok: true });
    }
    for (const table of ['a', 'b']) {
      expect(landed.get(table)?.columns.map(column => column.name)).toEqual(['id']);
    }
    expect(database.asked.filter(statement => statement.startsWith('DESCRIBE'))).toEqual(['DESCRIBE "a"', 'DESCRIBE "b"']);
    expect(open).toHaveBeenCalledOnce();
  } finally {
    await dashboard.close();
  }
});

it('leaves an unlanded table absent while learning its healthy sibling within one slot', async () => {
  const database = fakeSqlBackend({ refuseLoad: table => table === 'b' ? 'unavailable' : undefined });
  vi.spyOn(driver, 'openDuckDB').mockResolvedValue(database);
  const dashboard = buildDashboard(def(), { wasmLimits: { maxConcurrentOperations: 1 } });
  try {
    const session = dashboard.createSession();
    expect(await session.viewQuery({ table: 'a', columns: ['id'] })).toMatchObject({ ok: true });
    const landed = (session as unknown as { runtime: DashboardRuntime }).runtime.landedColumns;
    expect(landed.get('a')?.columns.map(column => column.name)).toEqual(['id']);
    expect(landed.get('b')).toBeUndefined();
  } finally {
    await dashboard.close();
  }
});

it('on a timed-out load refuses further loads and queries without a second attempt in memory', async () => {
  vi.useFakeTimers();
  const database = fakeSqlBackend();
  const load = vi.spyOn(database, 'load').mockImplementation(stuck);
  const close = vi.spyOn(database, 'close');
  const open = vi.spyOn(driver, 'openDuckDB').mockResolvedValue(database);
  const build = buildDashboardAsync(def(), { wasmLimits: { operationTimeoutMs: 10 } });
  await vi.advanceTimersByTimeAsync(10);
  const dashboard = await build;
  expect(dashboard.notes).toHaveLength(2);
  expect(dashboard.notes.join(' ')).toContain('load exceeded 10ms');
  expect(load).toHaveBeenCalledOnce();
  expect(open.mock.calls[0]![1]!.aborted).toBe(true);
  expect(dashboard.engines.a).toBe('wasm');
  expect((await dashboard.createSession().viewQuery({ table: 'a' })).ok).toBe(false);
  expect(database.asked).toHaveLength(0);
  await dashboard.close();
  expect(close).toHaveBeenCalledOnce();
});

it('limits concurrency before dispatch, releases the slot, then retires all reads when a query times out', async () => {
  vi.useFakeTimers();
  const database = fakeSqlBackend();
  const query = vi.spyOn(database, 'query').mockResolvedValueOnce([]).mockImplementation(stuck);
  const owner = ownedWasm(wasmLimits({ maxConcurrentOperations: 2, operationTimeoutMs: 50 }), async () => database);
  const connection = await owner.open();
  const first = connection.query('one');
  const second = connection.query('two');
  await expect(connection.query('three')).rejects.toThrow('maxConcurrentOperations');
  expect(query).toHaveBeenCalledTimes(2);
  await expect(first).resolves.toEqual([]);
  const later = connection.query('four');
  const outcomes = Promise.allSettled([second, later]);
  await vi.advanceTimersByTimeAsync(50);
  expect(await outcomes).toMatchObject(Array(2).fill({ status: 'rejected', reason: expect.objectContaining({ message: expect.stringContaining('query exceeded 50ms') }) }));
  await expect(connection.query('five')).rejects.toThrow('closed');
  expect(query).toHaveBeenCalledTimes(3);
  expect(database.closed()).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

it('does not accept a late blocking response if the timer could not run', async () => {
  const database = fakeSqlBackend();
  vi.spyOn(database, 'query').mockResolvedValue([]);
  const owner = ownedWasm(wasmLimits({ operationTimeoutMs: 100 }), async () => database);
  const connection = await owner.open();
  vi.spyOn(performance, 'now').mockReturnValueOnce(0).mockReturnValue(100);
  await expect(connection.query('DESCRIBE x')).rejects.toThrow('query exceeded 100ms');
  expect(database.closed()).toBe(true);
});

it('retains the original build refusal and closes its database even if cleanup fails', async () => {
  const tile = Uint8Array.of(1);
  const database = fakeSqlBackend();
  const close = vi.spyOn(database, 'close').mockRejectedValue(new Error('cleanup failed'));
  vi.spyOn(driver, 'openDuckDB').mockImplementation(async () => {
    tile[0] = 2;
    return database;
  });
  await expect(buildDashboardAsync({
    ...def(), resources: { tile: { format: 'bytes', via: 'inline', at: tile } },
  })).rejects.toThrow('inline bytes changed');
  expect(close).toHaveBeenCalledOnce();
});

it('keeps limits on the owning side of a shared host connection', async () => {
  vi.useFakeTimers();
  const database = fakeSqlBackend();
  const building = buildDashboardAsync(def(), {
    openSqlConnection: async () => {
      await new Promise(resolve => setTimeout(resolve, 40));
      return database;
    },
    wasmLimits: { startupTimeoutMs: 1, operationTimeoutMs: 1, maxConcurrentOperations: 1, maxFallbackBytes: 0 },
  });
  await vi.advanceTimersByTimeAsync(40);
  const dashboard = await building;
  expect(dashboard.notes).toEqual([]);
  await dashboard.close();
  expect(database.closed()).toBe(false);
  expect(database.landed).toHaveLength(2);
});
