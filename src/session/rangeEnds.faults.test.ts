/**
 * THE SIX FAULTS OF A RANGE'S TWO ENDS, reproduced at the session's door on
 * the memory engine (made-up rows). Each was a review's finding; each case
 * says what the door does now.
 */
import { describe, expect, it } from 'vitest';
import { buildDashboard } from '../def/index.js';
import { serializeLog } from '../log/index.js';
import type { Cause } from '../cause/index.js';
import type { FilterRange } from './types.js';

const cause: Cause = { requestedBy: 'user', computedBy: 'user', intent: 'a range' };

/** Five readings, each spelled its own way; `at` is the instant each one is. */
const READINGS = [
  { id: 'a', when: '2020-01-05', at: Date.UTC(2020, 0, 5) },
  { id: 'b', when: '2020-01-05T06:00:00Z', at: Date.UTC(2020, 0, 5, 6) },
  { id: 'c', when: '2020-01-05 12:00:00', at: Date.UTC(2020, 0, 5, 12) },
  { id: 'd', when: '2020-01-05T20:00:00-05:00', at: Date.UTC(2020, 0, 6, 1) },
  { id: 'e', when: '2020-01-06T00:30:00+01:00', at: Date.UTC(2020, 0, 5, 23, 30) },
];
const ROWS = READINGS.map(({ id, when }, i) => ({ id, when, level: i + 1 }));

const fresh = () =>
  buildDashboard({
    meta: { title: 'readings' },
    data: { t: { key: 'id', rows: ROWS, columns: { id: { role: 'identifier' }, when: { type: 'date', role: 'dimension' } } } },
    actors: { view: { actor: 'user' } },
    defaultTable: 't',
  }).createSession();

const filter = (s: ReturnType<typeof fresh>, range: unknown, field = 'when') =>
  s.dispatch({ verb: 'filter', viewId: 'view', field, range: range as FilterRange, cause });
const keptIds = async (s: ReturnType<typeof fresh>) => (await s.selectedRows()).map((r) => r['id']).sort();

describe('fault 1: a date end is a moment, never its spelling', () => {
  it.each([
    { range: ['2020-01-05T06:00:00Z', '2020-01-05T23:30:00Z'], from: Date.UTC(2020, 0, 5, 6), to: Date.UTC(2020, 0, 5, 23, 30) },
    { range: ['2020-01-05T12:00:00Z', null], from: Date.UTC(2020, 0, 5, 12), to: Infinity },
    { range: [null, '2020-01-05'], from: -Infinity, to: Date.UTC(2020, 0, 5) },
    { range: ['2020-01-05 06:00', '2020-01-06T02:00:00+01:00'], from: Date.UTC(2020, 0, 5, 6), to: Date.UTC(2020, 0, 6, 1) },
  ])('$range keeps the rows whose instant lies inside it', async ({ range, from, to }) => {
    const s = fresh();
    expect((await filter(s, range)).ok).toBe(true);
    expect(await keptIds(s)).toEqual(READINGS.filter((r) => r.at >= from && r.at <= to).map((r) => r.id));
  });
});

describe('fault 2: a low end above the high end is refused, not an empty selection', () => {
  it.each([
    { range: [5, 2], field: 'level' },
    { range: [{ exclusive: 5 }, 2], field: 'level' },
    { range: ['2020-01-06', '2020-01-05'], field: 'when' },
    { range: ['2020-01-05T01:00:00+02:00', '2020-01-04T22:00:00Z'], field: 'when' },
  ])('$range on $field', async ({ range, field }) => {
    const s = fresh();
    const r = await filter(s, range, field);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection.detail).toMatch(/the low end .* is above the high end/);
    expect(s.log.records).toHaveLength(0);
  });

  it('equal ends keep their meaning: one value, or nothing when an end leaves it out', async () => {
    const s = fresh();
    expect((await filter(s, [3, 3], 'level')).ok).toBe(true);
    expect(await keptIds(s)).toEqual(['c']);
    const t = fresh();
    expect((await filter(t, [3, { exclusive: 3 }], 'level')).ok).toBe(true);
    expect(await keptIds(t)).toEqual([]);
  });
});

describe('fault 3: a number end is finite', () => {
  it.each([
    { range: [Number.NaN, 3], says: 'the low end of the range is not a number' },
    { range: [1, Number.POSITIVE_INFINITY], says: 'with null for no bound on that side: [1, null] reads "at least 1"' },
    { range: [Number.NEGATIVE_INFINITY, 3], says: 'with null for no bound on that side: [null, 3] reads "up to 3"' },
  ])('$range is refused in words', async ({ range, says }) => {
    const s = fresh();
    const r = await filter(s, range, 'level');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection.detail).toContain(says);
    expect(s.log.records).toHaveLength(0);
  });
});

describe('fault 4: the door reads the caller range once', () => {
  it('a Proxy that answers differently each time is judged and stored as ONE range', async () => {
    let reads = 0;
    const range = new Proxy([1, 3], { get: (target, key, receiver) => (key === '1' && reads++ > 0 ? 99 : Reflect.get(target, key, receiver)), getOwnPropertyDescriptor: (target, key) => (key === '1' && reads++ > 0 ? { value: 99, writable: true, enumerable: true, configurable: true } : Reflect.getOwnPropertyDescriptor(target, key)) });
    const s = fresh();
    const r = await filter(s, range, 'level');
    expect(r.ok).toBe(true);
    expect(s.log.records.at(-1)!.value).toEqual([1, 3]);
    expect(await keptIds(s)).toEqual(['a', 'b', 'c']);
  });

  it('a throwing getter is a refusal, never a rejected dispatch', async () => {
    const range = [1, 3];
    Object.defineProperty(range, 1, { get: () => { throw new Error('boom'); } });
    const s = fresh();
    const r = await filter(s, range, 'level');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection.detail).toContain('getter');
    expect(s.log.records).toHaveLength(0);
  });
});

describe('fault 5: a stored range is read as it was written; only a malformed one is refused, in words', () => {
  // CHANGED ON PURPOSE (range-ends, fix 1): a record keeps what an earlier door admitted, and a replay reads it,
  // never refuses it. Only a clause no door could have written is refused. The bytes from 4.15.0 itself are pinned
  // in `./rangeEnds.stored.test.ts`.
  it.each([
    { edit: [3, 1], kept: [] },
    { edit: ['Jan 5 2020', '2020-01-06'], kept: [] },
    { edit: [null, null], kept: ['a', 'b', 'c', 'd', 'e'] },
  ])('$edit lands and keeps $kept', async ({ edit, kept }) => {
    const s = fresh();
    expect((await filter(s, [1, 3], 'level')).ok).toBe(true);
    const saved = JSON.parse(serializeLog(s.log.records)) as { value: unknown }[];
    saved[0]!.value = edit;
    const t = fresh();
    expect((await t.replay(JSON.stringify(saved))).ok).toBe(true);
    expect(t.log.records).toHaveLength(1);
    expect(await keptIds(t)).toEqual(kept);
  });

  it('a marker with another key is malformed: refused in words, never thrown', async () => {
    const s = fresh();
    expect((await filter(s, [1, 3], 'level')).ok).toBe(true);
    const saved = JSON.parse(serializeLog(s.log.records)) as { value: unknown }[];
    saved[0]!.value = [1, { exclusive: 3, extra: true }];
    const t = fresh();
    const r = await t.replay(JSON.stringify(saved));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.gap.detail).toContain('the high end: an end that leaves its value out is { exclusive: value } with no other key — got a record');
    expect(t.log.records).toHaveLength(0);
  });
});

describe('fault 6: a date end is written in a documented form', () => {
  it.each(['1', '0', 'Jan 5 2020', '2020-1-5', '2020/01/05', '2020-02-30'])('%s is refused with a sentence that shows a correct form', async (end) => {
    const s = fresh();
    const r = await filter(s, [end, '2020-12-31']);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection.detail).toContain('for example "2020-01-05" or "2020-01-05T10:30:00Z"');
    expect(s.log.records).toHaveLength(0);
  });
});

describe('twin check: a refused range changes nothing but the refusal it files', () => {
  it.each([[[5, 2], 'level'], [[Number.NaN, 3], 'level'], [['Jan 5 2020', null], 'when'], [[1, { exclusive: 3, x: 1 }], 'level']])('%j on %s', async (range, field) => {
    const s = fresh();
    expect((await filter(s, [1, 3], 'level')).ok).toBe(true);
    const [records, revision, gaps] = [[...s.log.records], s.revision, s.gaps()];
    const r = await filter(s, range, field as string);
    expect(r.ok).toBe(false);
    expect(s.log.records).toEqual(records);
    expect(s.revision).toBe(revision);
    expect(s.gaps().slice(0, gaps.length)).toEqual(gaps);
    expect(s.gaps().slice(gaps.length)).toEqual([expect.objectContaining({ code: 'guard-failed', op: 'filter', detail: (r as { rejection: { detail: string } }).rejection.detail })]);
    expect(await keptIds(s)).toEqual(['a', 'b', 'c']);
  });
});

describe('a cell\'s range side meets the same rule, refused in words', () => {
  const cell = (values: unknown) =>
    buildDashboard({
      meta: { title: 'readings' },
      data: { t: { key: 'id', rows: ROWS, columns: { id: { role: 'identifier' }, when: { type: 'date', role: 'dimension' } } } },
      actors: { view: { actor: 'user' } },
      capabilities: [{ viewId: 'view', canProbe: true, encodings: ['cell'] }],
      defaultTable: 't',
    }).createSession();
  it.each([
    [[[5, 2], 'a'], 'the x side: the low end of the range (5) is above the high end of the range (2)'],
    [['a', [Number.NaN, 3]], 'the y side: the low end of the range is not a number (NaN)'],
    [[['Jan 5 2020', null], 'a'], 'the x side: the low end of the range is "Jan 5 2020"'],
  ])('%j', async (values, says) => {
    const s = cell(values);
    const fields = (values[0] as unknown) === 'a' ? ['id', 'level'] : ['level', 'id'];
    const r = await s.dispatch({ verb: 'select', viewId: 'view', fields: fields as [string, string], values: values as never, cause });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.rejection).toMatchObject({ code: 'guard-failed' });
    if (!r.ok) expect(r.rejection.detail).toContain(says);
    expect(s.log.records).toHaveLength(0);
  });

  it('a cell whose range side the rule takes lands', async () => {
    const s = cell(null);
    const r = await s.dispatch({ verb: 'select', viewId: 'view', fields: ['level', 'id'], values: [[2, 4], 'c'], cause });
    expect(r.ok).toBe(true);
    expect(await keptIds(s)).toEqual(['c']);
  });
});
