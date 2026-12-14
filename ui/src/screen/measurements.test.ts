// @vitest-environment node
import { expect, it } from 'vitest';
import {
  applyMeasurementUpdate as apply, screenLeaders, type MeasurementSnapshot, type ScreenContextResult,
} from './index.js';

const chart = { chart: 'c1', title: 'Latency', unit: 'ms', omitted: 0, xLabel: 'Area', binned: false };
const row = { chart: 'c1', label: 'West', measure: 4, outline: 'none' as const };
const first: MeasurementSnapshot = {
  ok: true, kind: 'full', snapshot: 'a', charts: [chart],
  marks: [{ ...row, mark: 'W1' }, { ...row, mark: 'E1', label: 'East', measure: 6 }],
};
const next = {
  ok: true, kind: 'delta', base: 'a', snapshot: 'b', markIds: ['W2', 'E2'],
  changes: [{ ...row, index: 0, measure: 6, outline: 'selected' }],
} as const;
const wire = <T>(input: T): T => JSON.parse(JSON.stringify(input));

it('rebuilds values independently of axes and points to the new IDs for every tied leader', () => {
  const packet = wire(first);
  const held = apply(undefined, packet)!;
  const update = wire(next);
  const fresh = apply(held, update)!;
  expect(held).toEqual(first);
  expect(fresh.marks[0]).toEqual({ ...row, mark: 'W2', measure: 6, outline: 'selected' });
  expect(screenLeaders(fresh, 'c1')).toMatchObject({
    ok: true, snapshot: 'b', leaders: [{ label: 'West', mark: 'W2' }, { label: 'East', mark: 'E2' }],
  });
  Object.assign(packet.charts[0]!, { title: 'changed' });
  Object.assign(update.changes[0], { measure: 0 });
  expect(fresh.charts[0]).toEqual(chart);
  expect(fresh.marks[0]!.measure).toBe(6);
  expect(apply(fresh, next)).toBeUndefined();
  expect(apply(fresh, first)).toEqual(first);
});

it('keeps a zero, can shrink to empty, then requires every added row even on an empty base', () => {
  const zero = apply(first, { ...next, markIds: ['M'], changes: [{ ...row, index: 0, measure: 0 }] })!;
  expect(zero.marks).toEqual([{ ...row, mark: 'M', measure: 0 }]);
  const empty = apply(zero, { ...next, base: 'b', snapshot: 'c', markIds: [], changes: [] })!;
  expect(empty.marks).toEqual([]);
  expect(apply(empty, { ...next, base: 'c' })).toBeUndefined();
  expect(apply(empty, { ...next, base: 'c', markIds: ['W'] })!.marks[0]!.mark).toBe('W');
});

it('preserves declared omissions, keeps identical labels in different charts distinct and drops extra fields', () => {
  const other = { ...chart, chart: 'c2', field: 'area', omitted: 1, extra: 'private' };
  const read = apply(undefined, { ...first, charts: [chart, other],
    marks: [...first.marks, { ...row, chart: 'c2', mark: 'W3' }] })!;
  expect(read.charts[1]).not.toHaveProperty('extra');
  expect(read.charts[1]!.field).toBe('area');
  expect(screenLeaders(read, 'c2')).toEqual({ ok: false, reason: 'incomplete' });
  expect(screenLeaders(read, 'c1')).toMatchObject({ ok: true, measure: 6 });
});

it('drops refusals and missing or mismatched history, including a corrupted base', () => {
  expect(apply(first, { ok: false, reason: 'unavailable' })).toBeUndefined();
  expect(apply(undefined, next)).toBeUndefined();
  expect(apply({ ...first, snapshot: 'older' }, next)).toBeUndefined();
  expect(apply({ ...first, marks: [] }, next)).toBeUndefined();
  expect(apply({ ...first, charts: [] }, next)).toBeUndefined();
  expect(apply(next as unknown as MeasurementSnapshot, next)).toBeUndefined();
});

const replacement = next.changes[0];
it.each([
  null, { ...first, ok: 1 }, { ...first, kind: 'page' }, { ...first, snapshot: '' },
  ...['base', 'markIds', 'changes'].map(key => ({ ...first, [key]: [] })),
  ...['marks', 'charts'].map(key => ({ ...next, [key]: [] })),
  ...[null, [], [chart, chart], Array(25).fill(chart), [null],
    ...[{ chart: '' }, { title: '' }, { unit: '' }, { offset: 0 }, { total: 3 },
      { nextOffset: null }, { omitted: -1 }, { omitted: 1.2 }, { binned: 'no' },
      { xLabel: '' }].map(value => [{ ...chart, ...value }]),
  ].map(charts => ({ ...first, charts })),
  ...[false, Array(25).fill(row), [null], ...[{ mark: '' }, { chart: 'missing' },
    { label: '' }, { measure: NaN }, { outline: 'unknown' }].map(value => [{ ...row, mark: 'W', ...value }]),
    [first.marks[0], { ...row, mark: 'different' }],
  ].map(marks => ({ ...first, marks })),
  ...[null, [''], ['M','M'], Array(25).fill('M'), ['A','B','C']].map(markIds => ({ ...next, markIds })),
  ...[null, Array(25).fill(replacement), [null], [replacement, replacement],
    [{ ...replacement, index: 1 }, replacement],
    ...[0.5, -1, 2].map(index => [{ ...replacement, index }]),
    [{ ...replacement, label: 'East' }], [{ ...replacement, chart: 'c2' }],
  ].map(changes => ({ ...next, changes })),
  { ...next, snapshot: 'a' }, { ...next, snapshot: '' },
  { ...next, markIds: ['µ'.repeat(2200)] },
].map((packet, i) => [i, packet] as const))('refuses malformed packet %i', (_, packet) => {
  expect(apply(first, packet as ScreenContextResult)).toBeUndefined();
});

it('checks the reconstructed UTF-8 budget even when the input delta fits', () => {
  const base = apply(undefined, { ...first, charts: [{ ...chart, title: 'µ'.repeat(1600) }] });
  expect(base).toBeDefined();
  const changes = [{ ...replacement, label: 'µ'.repeat(550) }];
  expect(apply(base, { ...next, changes })).toBeUndefined();
});

it('applies the UTF-8 wire limit before projecting extra full-packet fields', () => {
  const bytes = new TextEncoder().encode(JSON.stringify({ ...first, ignored: '' })).length;
  const pad = 4096 - bytes;
  const ignored = 'µ'.repeat(Math.floor(pad / 2)) + 'x'.repeat(pad % 2);
  const edge = { ...first, ignored };
  const over = { ...first, ignored: ignored + 'x' };
  expect(apply(undefined, edge)).toEqual(first);
  expect(apply(undefined, over)).toBeUndefined();
  expect(apply(over, next)).toBeUndefined();
});
