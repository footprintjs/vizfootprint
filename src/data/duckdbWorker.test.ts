import { afterEach, expect, it, vi } from 'vitest';
import { duckdbConnection, openDuckDB } from './duckdbConnection.js';
import { canLoad } from './sqlConnection.js';

/** Exercise the real browser adapter without downloading a bundle or starting a browser. */
function installDriver() {
  const worker = new EventTarget();
  const terminate = vi.fn();
  const disconnect = vi.fn(async () => {});
  const instantiate = vi.fn(async () => {});
  const query = vi.fn(async () => ({ toArray: () => [{ id: 1 }] }));
  const registerFileBuffer = vi.fn(async () => {});
  const revoked = vi.spyOn(URL, 'revokeObjectURL');
  vi.stubGlobal('Worker', class {
    constructor() { return Object.assign(worker, { terminate }); }
  });
  vi.doMock('@duckdb/duckdb-wasm', () => ({
    ConsoleLogger: class {},
    VoidLogger: class {},
    getJsDelivrBundles: () => ({}),
    selectBundle: async () => ({ mainWorker: 'https://example.invalid/worker.js', mainModule: 'db.wasm' }),
    AsyncDuckDB: class {
      instantiate = instantiate;
      registerFileBuffer = registerFileBuffer;
      terminate = terminate;
      async open() {}
      async connect() { return { close: disconnect, query }; }
    },
  }));
  return { worker, terminate, disconnect, instantiate, revoked, registerFileBuffer, query };
}

afterEach(() => {
  vi.doUnmock('@duckdb/duckdb-wasm');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('names a missing peer before allocating any worker', async () => {
  vi.doMock('@duckdb/duckdb-wasm', () => { throw new Error('unavailable'); });
  await expect(duckdbConnection({ host: 'browser' })()).rejects.toThrow('Could not load the optional');
});

it('revokes the object URL if a browser refuses to construct the worker', async () => {
  const { revoked, terminate } = installDriver();
  vi.stubGlobal('Worker', class { constructor() { throw new Error('worker policy'); } });
  await expect(duckdbConnection()()).rejects.toThrow('worker policy');
  expect(revoked).toHaveBeenCalledOnce();
  expect(terminate).not.toHaveBeenCalled();
});

it.each(['', 'worker blocked'])('handles worker error events with message %j and revokes its URL', async message => {
  const { instantiate, worker, terminate, revoked } = installDriver();
  instantiate.mockImplementation(() => {
    worker.dispatchEvent(Object.assign(new Event('error'), { message }));
    return new Promise(() => {});
  });
  await expect(duckdbConnection({ log: true })()).rejects.toThrow(message || 'startup error');
  expect(terminate).toHaveBeenCalledOnce();
  expect(revoked).toHaveBeenCalledOnce();
});

it('interrupts stalled browser startup and does not open a database when it resumes', async () => {
  const { instantiate, terminate, revoked } = installDriver();
  const controller = new AbortController();
  let resume!: () => void;
  instantiate.mockImplementation(() => new Promise(resolve => {
    resume = resolve;
    controller.abort(new Error('too late'));
  }));
  await expect(openDuckDB({}, controller.signal)).rejects.toThrow('too late');
  expect(terminate).toHaveBeenCalledOnce();
  expect(revoked).toHaveBeenCalledOnce();
  resume();
  await Promise.resolve();
  expect(terminate).toHaveBeenCalledOnce();
});

it('skips a worker disconnect on an interrupted statement and still terminates the database', async () => {
  const { terminate, disconnect, revoked } = installDriver();
  const controller = new AbortController();
  const connection = await openDuckDB({}, controller.signal);
  expect(await connection.query('SELECT 1 AS id')).toEqual([{ id: 1 }]);
  expect(revoked).toHaveBeenCalledOnce();
  controller.abort();
  await connection.close!();
  expect(disconnect).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});

it('bounds a stalled disconnect even when no query is active', async () => {
  const { terminate, disconnect } = installDriver();
  disconnect.mockImplementation(() => new Promise(() => {}));
  const connection = await duckdbConnection()();
  vi.useFakeTimers();
  const result = expect(connection.close!()).rejects.toThrow('disconnect timed out');
  await vi.advanceTimersByTimeAsync(20_000);
  await result;
  expect(disconnect).toHaveBeenCalledOnce();
  expect(terminate).toHaveBeenCalledOnce();
});

it('never submits CREATE after a late file registration on a retired worker', async () => {
  const { terminate, registerFileBuffer, query } = installDriver();
  const controller = new AbortController();
  const connection = await openDuckDB({}, controller.signal);
  if (!canLoad(connection)) throw new Error('expected a loading connection');
  let resume!: () => void;
  registerFileBuffer.mockImplementation(() => new Promise(resolve => { resume = resolve; }));
  const loading = connection.load('a', { kind: 'rows', rows: [{ n: 1 }] });
  controller.abort(new Error('retired'));
  await connection.close!();
  resume();
  await expect(loading).rejects.toThrow('retired');
  expect(query).not.toHaveBeenCalled();
  expect(terminate).toHaveBeenCalledOnce();
});
