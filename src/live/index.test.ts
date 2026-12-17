import { describe, expect, it, vi } from 'vitest';
import { createLiveTable, type LiveChange, type LiveOptions } from './index.js';

const a = { id: 'a', value: 1 };
const b = { id: 'b', value: 2 };
const c = { id: 'c', value: 3 };
const put = (row: typeof a) => ({ op: 'put', row }) as const;
const drop = (id: string) => ({ op: 'delete', id }) as const;
const base = { rows: [a], maxRows: 2 };

describe('ordered keyed updates', () => {
  it('commits the entire contiguous prefix before notifying and protects retained pictures', () => {
    const first = { ...a }, correction = { ...a, value: 4 };
    const table = createLiveTable({ ...base, rows: [first] });
    const start = table.read();
    const seen: number[] = [];
    const detach = table.subscribe(() => { seen.push(table.read().version); });
    first.value = -20;
    expect(table.push({ version: 3, changes: [put(c), drop('a')] }).status).toBe('buffered');
    expect(table.push({ version: 2, changes: [put(correction)] })).toEqual({
      status: 'buffered', pending: 2, missing: 1, version: 0,
    });
    correction.value = -30;
    expect(table.read()).toBe(start);
    expect(table.push({ version: 3, changes: [] }).status).toBe('duplicate');
    expect(table.push({ version: 1, changes: [put(b)] })).toEqual({
      status: 'committed', pending: 0, missing: null, version: 3,
    });
    expect(table.read()).toEqual({ version: 3, rows: [b, c] });
    expect(start).toEqual({ version: 0, rows: [a] });
    expect(table.push({ version: 2, changes: [] }).status).toBe('stale');
    expect(seen).toEqual([0, 0, 3]);
    detach();
    table.push({ version: 4, changes: [drop('absent')] });
    expect(seen).toEqual([0, 0, 3]);
    for (const item of [start, start.rows, start.rows[0], table.read(), table.status()]) {
      expect(Object.isFrozen(item)).toBe(true);
    }
  });

  it('copies buffered corrections and rejects same-id stale gestures, other feeds and partial selections', () => {
    const table = createLiveTable(base);
    const start = table.read();
    const correction = { ...a, value: 9 };
    const changes = [put(correction)];
    table.push({ version: 2, changes });
    correction.value = -1;
    changes.length = 0;
    expect(table.select(start, ['a'])).toEqual({ ok: true, rows: [a] });
    table.push({ version: 1, changes: [put(b)] });
    expect(table.select(start, ['a'])).toEqual({ ok: false, reason: 'stale' });
    expect(table.select({ ...table.read() }, ['a'])).toEqual({ ok: false, reason: 'stale' });
    expect(table.select(table.read(), ['b', 'a'])).toEqual({ ok: true, rows: [b, { ...a, value: 9 }] });
    expect(table.select(table.read(), ['b', 'c'])).toEqual({ ok: false, reason: 'missing' });
    expect(table.select(table.read(), [])).toEqual({ ok: true, rows: [] });
  });

  it('admits a missing message at full pending capacity and identifies what needs replay', () => {
    const table = createLiveTable({ ...base, maxPending: 1, maxChanges: 1, version: 10 });
    expect(table.push({ version: 12, changes: [] }).status).toBe('buffered');
    expect(table.push({ version: 13, changes: [put(b)] }).status).toBe('backpressure');
    expect(table.push({ version: 11, changes: [] })).toEqual({
      status: 'committed', pending: 0, version: 12, missing: 13,
    });
    expect(table.push({ version: 13, changes: [put(b), put(c)] }).status).toBe('backpressure');
    expect(table.push({ version: 13, changes: [put(c)] }).missing).toBeNull();
    expect(table.read().rows).toEqual([a, c]);
    const strict = createLiveTable({ ...base, maxPending: 0 });
    expect(strict.push({ version: 2, changes: [] }).status).toBe('backpressure');
    expect(strict.status()).toEqual({ pending: 0, missing: 1, version: 0 });
  });

  it('stops before the first oversized version with no partial writes, even on drain', () => {
    const table = createLiveTable(base);
    const snapshot = table.read();
    const oversized = [put(b), put(c), put({ ...a, value: -3 })];
    expect(table.push({ version: 1, changes: oversized }).status).toBe('capacity');
    expect(table.read()).toBe(snapshot);
    expect(table.push({ version: 2, changes: oversized }).status).toBe('buffered');
    expect(table.push({ version: 3, changes: [drop('a')] }).status).toBe('buffered');
    expect(table.push({ version: 1, changes: [put(b)] })).toEqual({
      status: 'capacity', version: 1, pending: 1, missing: 2,
    });
    expect(table.read().rows).toEqual([a, b]);
    expect(table.push({ version: 2, changes: [put(c), drop('b')] }).version).toBe(3);
    expect(table.read().rows).toEqual([c]);
  });

  it('accepts only scalar fields and string keys and never advances through malformed versions', () => {
    const r = { id: '__proto__', note: null, text: '', valid: true };
    expect(createLiveTable({ rows: [r], maxRows: 1 }).read().rows).toEqual([r]);
    const table = createLiveTable(base);
    const listener = vi.fn();
    table.subscribe(listener);
    for (const changes of [[put(a), drop('a')], [{ op: 'omit' }], [drop('')], [put({ ...a, value: Infinity })]]) {
      expect(() => table.push({ version: 1, changes: changes as LiveChange<typeof a>[] })).toThrow(TypeError);
    }
    expect(listener).not.toHaveBeenCalled();
    expect(table.read().version).toBe(0);
    for (const options of [
      { version: -1 }, { maxRows: 0 }, { maxPending: 1.2 }, { maxChanges: NaN },
      { rows: [a, a] }, { rows: [a, b, c] }, { rows: [{ id: 1 }] }, { rows: [{ ...b, value: {} }] },
      { rows: [{ ...a, [Symbol()]: 1 }] },
    ]) {
      expect(() => createLiveTable({ ...base, ...options } as LiveOptions<typeof a>)).toThrow();
    }
  });
});
