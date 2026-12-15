import { expect, it, vi } from 'vitest';
import { executeSpatialFilter, spatialKeySelection, type SpatialRequest, type SpatialSelection } from './index.js';

const input = {
  coordinates: 'planar', layers: ['sites'], predicate: 'intersects', shape: { kind: 'box', bounds: [0, 0, 2, 2] },
} as const;

it('selects local keys or a host query handle without opening a second receiver', async () => {
  const memory = vi.fn(() => ({ filter: (request: SpatialRequest) => spatialKeySelection(request, {
    id: 'sites', complete: true, field: 'code',
    records: [{ key: 'here', geometry: { type: 'Point', coordinates: [1, 1] } }],
  }) }));
  const remote = { handle: 'filtered', filter() { return this.handle; } };
  const server = vi.fn(() => remote);
  const adapters = { get memory() { return memory(); }, get server() { return server(); } };
  const run = (rowCountEstimate?: number) => executeSpatialFilter<SpatialSelection | string>(
    input, { adapters, stats: { rowCountEstimate } });
  expect(await run(8192)).toMatchObject({ engine: 'memory', result: { ok: true, count: 1 } });
  expect(server).not.toHaveBeenCalled();
  for (const rows of [8193, 1_000_000, undefined]) {
    expect(await run(rows)).toEqual({ engine: 'server', result: 'filtered' });
  }
  expect(memory).toHaveBeenCalledOnce();
  expect(server).toHaveBeenCalledTimes(3);
});

it('honors stricter capacities and does not access the memory engine on an oversized or unknown request', async () => {
  const thresholds = { maxMemoryRows: 2, maxWasmRows: 10_000, maxMemoryBytes: 500, maxWasmBytes: 1000 };
  const memory = { filter: vi.fn(() => 'local') };
  const adapters = { memory, wasm: { filter: () => 'columnar' } };
  for (const stats of [{ rowCountEstimate: 3 }, { byteSizeEstimate: 100 }, { rowCountEstimate: 8193 }]) {
    expect(await executeSpatialFilter(input, { adapters, thresholds, stats })).toEqual({ engine: 'wasm', result: 'columnar' });
  }
  await expect(executeSpatialFilter(input, { adapters, engine: 'memory', stats: { rowCountEstimate: 8193 } }))
    .rejects.toThrow(/No eligible spatial/);
  await expect(executeSpatialFilter({ ...input, layers: [] }, { adapters })).rejects.toThrow(/target layers/);
  expect(memory.filter).not.toHaveBeenCalled();
});

it('pins request data before an asynchronous read and stops on cancellation or denial', async () => {
  const controller = new AbortController();
  const { signal } = controller;
  const layers = ['sites'];
  const filter = vi.fn(async (request: SpatialRequest, incoming?: AbortSignal) => {
    expect(incoming).toBe(signal);
    await Promise.resolve();
    expect(request.layers).toEqual(['sites']);
    expect(Object.isFrozen(request.shape)).toBe(true);
    return 'handle';
  });
  const pending = executeSpatialFilter({ ...input, layers }, { signal, adapters: { server: { filter } } });
  layers.push('later');
  expect(await pending).toEqual({ engine: 'server', result: 'handle' });
  const options = { signal, stats: { rowCountEstimate: 1 }, adapters: { server: { filter } } };
  await expect(executeSpatialFilter(input, { ...options, adapters: { ...options.adapters,
    memory: { filter: () => { throw Error('denied'); } } } })).rejects.toThrow('denied');
  const wait = executeSpatialFilter(input, { ...options, adapters: { ...options.adapters,
    memory: { filter: () => new Promise<string>(() => {}) } } });
  controller.abort();
  await expect(wait).rejects.toThrow();
  await expect(executeSpatialFilter(input, options)).rejects.toThrow();
  expect(filter).toHaveBeenCalledOnce();
});
