import { describe, expect, it, vi } from 'vitest';
import { calculateMeasure } from './route.js';
import { profileMeasureAdapter } from './profile.js';
import { createArrayProfileProvider } from '../profile/memory.js';
import { DEFAULT_ENGINE_THRESHOLDS } from '../chooseEngine.js';
import type { MeasureAdapter, MeasureOptions, MeasureQuery } from './types.js';
import { sameMeasureQuery, validateMeasureQuery, validateMeasureResult } from './validate.js';

const query: MeasureQuery = {
  source: { id: 'observations', version: 'a' }, selectionRef: 'selected',
  field: 'duration', unit: 'ms', grain: 'one observation', statistic: 'mean',
};
const scalar = (q: MeasureQuery) => ({ query: q, rows: 3, known: 2, value: 5 });
const thresholds = { ...DEFAULT_ENGINE_THRESHOLDS, maxMemoryBytes: 100, maxWasmRows: 500_000, maxWasmBytes: 500 };
const named = ['memory', 'wasm', 'server'] as const;
const adapters = () => ({ memory: { calculate: vi.fn(scalar) }, wasm: { calculate: vi.fn(scalar) }, server: { calculate: vi.fn(scalar) } });
const run = (adapter: MeasureAdapter, options: Partial<MeasureOptions> = {}) =>
  calculateMeasure(query, { engine: 'server', adapters: { server: adapter }, ...options });

describe('one measure, one route', () => {
  it.each([
    [300_000, 100, 'memory'], [300_001, 0, 'wasm'], [0, 101, 'wasm'], [500_000, 500, 'wasm'],
    [500_001, 0, 'server'], [2, 501, 'server'],
  ] as const)('routes %i rows and %i bytes through %s only', async (rowCountEstimate, byteSizeEstimate, engine) => {
    const pool = adapters();
    const result = await calculateMeasure(query, { stats: { rowCountEstimate, byteSizeEstimate }, thresholds, adapters: pool });
    expect(result).toEqual({ engine, ...scalar(query) });
    for (const id of named) expect(pool[id].calculate).toHaveBeenCalledTimes(id === engine ? 1 : 0);
  });

  it('promotes when an adapter is absent, never demotes or retries failed work', async () => {
    const { memory, server } = adapters();
    const stats = { rowCountEstimate: 400_000 };
    expect((await calculateMeasure(query, { stats, adapters: { memory, server } })).engine).toBe('server');
    await expect(calculateMeasure(query, { stats, adapters: { memory } })).rejects.toThrow(/adapter/);
    await expect(calculateMeasure(query, { engine: 'server', adapters: { memory } })).rejects.toThrow(/adapter/);
    await expect(calculateMeasure(query, { engine: 'wasm', adapters: { server } })).rejects.toThrow(/adapter/);
    server.calculate.mockImplementation(() => { throw new Error("Unavailable"); });
    await expect(calculateMeasure(query, { stats, adapters: { memory, server } })).rejects.toThrow('Unavailable');
    expect(memory.calculate).not.toHaveBeenCalled();
    expect(server.calculate).toHaveBeenCalledTimes(2);
  });

  it('unknown size is server only. An explicit engine can handle pre-scoped data', async () => {
    const pool = adapters();
    expect((await calculateMeasure(query, { adapters: pool })).engine).toBe('server');
    expect((await calculateMeasure(query, { adapters: pool, engine: 'memory' })).engine).toBe('memory');
    expect((await calculateMeasure(query, { stats: { byteSizeEstimate: 80 }, adapters: pool, thresholds })).engine).toBe('memory');
    await expect(calculateMeasure(query, { adapters: { memory: pool.memory } })).rejects.toThrow(/adapter/);
    await expect(calculateMeasure(query, { engine: 'other' as never, adapters: pool })).rejects.toThrow(/engine/);
    expect((await calculateMeasure(query, { stats: { byteSizeEstimate: 80 }, adapters: pool })).engine).toBe('server');
    const bytesOnly = { ...thresholds, maxMemoryRows: Infinity, maxWasmRows: Infinity };
    expect((await calculateMeasure(query, { stats: { rowCountEstimate: 10_000_000_000 },
      adapters: pool, thresholds: bytesOnly })).engine).toBe('server');
    for (const limit of [{ maxMemoryRows: 500_001 }, { maxMemoryBytes: 501 }]) {
      await expect(calculateMeasure(query, { adapters: pool, thresholds: { ...thresholds, ...limit } })).rejects.toThrow(/ordered/);
    }
    for (const n of [NaN, Infinity, -1, 2.3, Number.MAX_SAFE_INTEGER + 1]) {
      await expect(calculateMeasure(query, { adapters: pool, stats: { rowCountEstimate: n } })).rejects.toThrow();
    }
    await expect(calculateMeasure(query, { adapters: pool, stats: { rowCountEstimate: 2 }, thresholds: { ...thresholds, maxMemoryRows: -4 } })).rejects.toThrow();
  });

  it('uses an immutable request and refuses a changed population or raw row payload', async () => {
    const input = structuredClone(query);
    const pending = calculateMeasure(input, { adapters: { server: { calculate: async q => {
      await Promise.resolve();
      expect(Object.isFrozen(q.source)).toBe(true);
      return scalar(q);
    } } } });
    Object.assign(input.source, { version: "b" });
    expect((await pending).query).toEqual(query);
    const base = scalar(query);
    for (const edit of [
      { rows: 1 }, { rows: -1 }, { rows: 3.4 }, { known: -2 }, { known: 1.8 },
      { value: null }, { value: NaN }, { known: 0 }, { raw: [1] },
      { query: { ...query, selectionRef: 'changed' } }, { query: { ...query, source: { ...query.source, version: 'stale' } } },
    ]) {
      await expect(run({ calculate: () => ({ ...base, ...edit }) })).rejects.toThrow();
    }
    expect(Object.isFrozen(await run({ calculate: () => base }))).toBe(true);
  });

  it('checks cancellation before dispatch and discards a late result', async () => {
    const controller = new AbortController();
    const server = { calculate: vi.fn(async (q: MeasureQuery, signal?: AbortSignal) => {
      expect(signal).toBe(controller.signal);
      controller.abort();
      return scalar(q);
    }) };
    await expect(run(server, { signal: controller.signal })).rejects.toThrow();
    await expect(run(server, { signal: controller.signal })).rejects.toThrow();
    expect(server.calculate).toHaveBeenCalledOnce();
  });
});

describe('measurement scope', () => {
  it('validates the exact schema, engine and interval', () => {
    for (const window of [{ startMs: 0, endMs: 0 }, { startMs: 2, endMs: 1 }, { startMs: 0.5, endMs: 2 },
      { startMs: 0, endMs: 1.5 }, { startMs: -Number.MAX_SAFE_INTEGER, endMs: 1 }]) {
      expect(() => validateMeasureQuery({ ...query, window })).toThrow();
    }
    expect(() => validateMeasureQuery({ ...query, statistic: 'guess' as never })).toThrow();
    expect(() => validateMeasureResult({ ...scalar(query), engine: 'x' as never })).toThrow();
    const timed = { ...query, window: { startMs: 1, endMs: 2 } };
    const copy = validateMeasureQuery(timed);
    expect(sameMeasureQuery(timed, copy)).toBe(true);
    for (const change of [{ field: 'x' }, { grain: 'different' }, { unit: 's' }, { statistic: 'min' as const },
      { source: { id: 'other', version: 'a' } }, { window: { startMs: 1, endMs: 3 } }, { window: undefined }]) {
      expect(sameMeasureQuery(timed, { ...timed, ...change })).toBe(false);
    }
  });
});

describe('profile adapter', () => {
  const make = (q: MeasureQuery, values: (number | null)[]) => profileMeasureAdapter(createArrayProfileProvider({
    source: query.source, grain: query.grain, table: 'events',
    columns: [{ name: query.field, type: 'number', role: 'measure', unit: query.unit, meaning: 'Elapsed' }],
  }, values.map(duration => ({ duration }))), q);
  it('reuses the numeric profile, preserving nulls and zero', async () => {
    for (const [statistic, value] of [['mean', 5], ['sum', 10], ['min', 0], ['max', 10]] as const) {
      const q = { ...query, statistic };
      const result = await calculateMeasure(q, { stats: { rowCountEstimate: 3 }, adapters: { memory: make(q, [0, null, 10]) } });
      expect(result).toEqual({ engine: 'memory', query: q, value, rows: 3, known: 2 });
    }
    expect((await run(make(query, [null]))).value).toBeNull();
    const one = { ...query, statistic: 'value' } as const;
    expect((await make(one, [0]).calculate(one)).value).toBe(0);
    await expect(make(one, [0, null]).calculate(one)).rejects.toThrow(/single value/);
  });
  it('checks binding, source, grain and unit', async () => {
    await expect(run(make({ ...query, selectionRef: 'other' }, [0]))).rejects.toThrow();
    for (const q of [{ ...query, unit: 's' }, { ...query, grain: 'one day' }]) {
      await expect(make(q, [10]).calculate(q)).rejects.toThrow(/schema/);
    }
  });
});
