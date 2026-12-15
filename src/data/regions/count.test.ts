import { expect, it, vi } from 'vitest';
import { countRegions } from './count.js';
import { memoryRegionAdapter } from './memory.js';
import type { RegionCounts, RegionQuery } from './types.js';

const scope = { source: { id: 'points', version: 'v1' }, key: 'id', field: 'area', selectionRef: 'north' };
const row = { id: 'p1', area: 'A' };
const answer = (query: RegionQuery): RegionCounts =>
  ({ query, complete: true, total: 1, unlocated: 0, data: [{ region: 'A', value: 1 }] });

it('does not open a connection or read rows until the eligible engine is selected', async () => {
  const read = vi.fn(() => [row]);
  const memory = memoryRegionAdapter(scope, read);
  const server = { count: vi.fn(answer) };
  const wasm = { count: vi.fn(answer) };
  const open = vi.fn(() => wasm);
  const adapters = { memory, get wasm() { return open(); }, server };
  const thresholds = { maxMemoryRows: 4, maxWasmRows: 6, maxMemoryBytes: 100, maxWasmBytes: 200 };
  for (const [stats, engine] of [
    [{}, 'server'], [{ rowCountEstimate: 7 }, 'server'], [{ byteSizeEstimate: 201 }, 'server'],
    [{ byteSizeEstimate: 100 }, 'memory'], [{ rowCountEstimate: 4 }, 'memory'],
  ] as const) {
    expect(await countRegions(scope, { stats, thresholds, adapters })).toEqual({ ...answer(scope), engine });
  }
  expect(read).toHaveBeenCalledTimes(2);
  expect(server.count).toHaveBeenCalledTimes(3);
  expect(open).not.toHaveBeenCalled();
  for (const stats of [{ rowCountEstimate: 5 }, { rowCountEstimate: 6 }, { byteSizeEstimate: 101 }]) {
    expect((await countRegions(scope, { stats, thresholds, adapters })).engine).toBe('wasm');
  }
  expect(open).toHaveBeenCalledTimes(3);
  expect(wasm.count).toHaveBeenCalledTimes(3);
});

it('can promote absent adapters but never retries a denied or incomplete read in a different engine', async () => {
  const server = { count: vi.fn(answer) };
  const stats = { rowCountEstimate: 1 };
  expect((await countRegions(scope, { stats, adapters: { server } })).engine).toBe('server');
  await expect(countRegions(scope, { engine: 'memory', adapters: { server } })).rejects.toThrow(/No eligible/);
  const memory = { count: () => { throw new Error('denied'); } };
  await expect(countRegions(scope, { stats, adapters: { memory, server } })).rejects.toThrow('denied');
  const wasm = { count: () => ({ ...answer(scope), complete: false } as unknown as RegionCounts) };
  await expect(countRegions(scope, { stats, adapters: { wasm, server } })).rejects.toThrow(/Incomplete/);
  expect(server.count).toHaveBeenCalledOnce();
});

it('rejects stale scope, wrong totals, partial groups and additional data from a host', async () => {
  const item = { region: 'A', value: 1 };
  for (const edit of [
    { query: { ...scope, selectionRef: 'south' } }, { query: { ...scope, key: 'old' } },
    { query: { ...scope, field: 'old' } }, { query: { ...scope, source: { ...scope.source, version: 'v2' } } },
    { total: 2 }, { total: 0.5 }, { unlocated: 1.5 }, { unlocated: -1 },
    { data: {} }, { data: Array(4097).fill(item) }, { data: [item, item] },
    { data: [{ ...item, value: 1.5 }] }, { data: [{ ...item, value: 0 }] },
    { data: [{ ...item, region: ' ' }] }, { data: [{ ...item, rows: [row] }] },
  ]) {
    const server = { count: () => ({ ...answer(scope), ...edit } as RegionCounts) };
    await expect(countRegions(scope, { adapters: { server } })).rejects.toThrow();
  }
});

it('binds a detached immutable scope and freezes the returned observations', async () => {
  const request = structuredClone(scope);
  const server = { count: async (q: RegionQuery) => { await Promise.resolve(); return answer(q); } };
  const pending = countRegions(request, { adapters: { server } });
  request.source.version = 'later';
  const reply = await pending;
  expect(reply.query).toEqual(scope);
  for (const object of [reply, reply.query, reply.query.source, reply.data, reply.data[0]]) {
    expect(Object.isFrozen(object)).toBe(true);
  }
});

it('stops waiting for a host that ignores cancellation and refuses an already aborted read', async () => {
  const controller = new AbortController();
  const server = { count: vi.fn(() => new Promise<RegionCounts>(() => {})) };
  const options = { signal: controller.signal, adapters: { server } };
  const pending = countRegions(scope, options);
  controller.abort(new Error('stopped'));
  await expect(pending).rejects.toThrow(/cancelled/);
  await expect(countRegions(scope, options)).rejects.toThrow('stopped');
  expect(server.count).toHaveBeenCalledOnce();
});
