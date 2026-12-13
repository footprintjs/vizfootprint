import { it, expect } from 'vitest';
import { applyDashboardUpdate as apply, type DashboardUpdate } from './index.js';

const line = { kind: 'line', viewId: 'path', selections: [], channels: {}, hovered: 0, partlyHovered: 0 } as const;
const map = { ...line, viewId: 'region', kind: 'map' } as const;
const full = { kind: 'full', dataVersion: 'v4', cursor: 4, charts: [line, map], revision: 3, omittedCharts: 0 } as const;
const update = { kind: 'delta', cursor: undefined, base: 3, revision: 4, changed: [{ index: 1, chart: { ...map, marks: 4 } }] } as const;

it('applies a serialized change without mutating its base, including a cleared cursor', () => {
  const first = apply(undefined, JSON.parse(JSON.stringify(full)))!;
  expect(first).not.toHaveProperty('kind');
  const current = apply(first, JSON.parse(JSON.stringify(update)))!;
  expect(current).toEqual({ charts: [line, update.changed[0].chart], omittedCharts: 0, dataVersion: 'v4', revision: 4 });
  expect(current.cursor).toBeUndefined();
  expect(first.cursor).toEqual(4);
  expect(first.charts[1]).toEqual(map);
  expect(apply(first, { ...update, changed: [], revision: 3, cursor: 4 })).toEqual(first);
});

it('rejects lost, non-contiguous and ambiguous updates', () => {
  const first = apply(undefined, full)!;
  expect(apply(undefined, update)).toBeUndefined();
  const change = update.changed[0];
  const invalid = [
    null, { ...update, kind: 'other' }, { ...update, revision: -1 }, { ...update, base: 2.5 },
    { ...full, base: 1 }, { ...full, changed: [] }, { ...full, cursor: [] }, { ...full, dataVersion: null },
    { ...update, charts: [] }, { ...update, dataVersion: 'v5' }, { ...update, omittedCharts: 4 },
    { ...update, cursor: {} }, { ...update, cursor: Infinity },
    { ...full, omittedCharts: 1 }, { ...full, charts: null }, { ...full, charts: Array(33).fill(line) },
    { ...full, charts: [{ ...line, viewId: '' }] }, { ...full, charts: [{ ...line, viewId: 'x'.repeat(161) }] },
    { ...full, charts: [null] }, { ...full, charts: [{}] }, { ...full, charts: [{viewId: 'a'}] },
    { ...update, base: 2 }, { ...update, revision: 2 }, { ...update, changed: null },
    { ...update, revision: 3 }, { ...update, revision: 3, changed: [] },
    ...[[change, change], [change, change, change], [null], [{...change,index:2}], [{...change,index:-1}],
        [{...change,index:0}], [{...change,index:0.1}], [{...change,chart:null}],
        [{...change,chart:{ ...map, kind:'bar' }}]].map(changed => ({ ...update, changed })),
  ];
  for (const packet of invalid) expect(apply(first, packet as DashboardUpdate)).toBeUndefined();
  expect(apply({...first, omittedCharts: 1}, update)).toBeUndefined();
});

it('accepts a cleared cursor and a finite numeric data version from a full packet', () => {
  const first = apply(undefined, { ...full, dataVersion: 1, cursor: 'step' });
  expect(apply(first, { ...update, cursor: null })).toMatchObject({ cursor: null, dataVersion: 1 });
});

it('allows capped descriptions by request only and never continues an incomplete chain', () => {
  const capped = { ...full, omittedCharts: 3 };
  const opt = { allowPartial: true };
  const initial = apply(undefined, JSON.parse(JSON.stringify(capped)), opt)!;
  expect(initial.omittedCharts).toBe(3);
  expect(apply(initial, update, opt)).toBeUndefined();
  expect(apply(initial, full, opt)).toEqual(apply(undefined, full));
  expect(apply(undefined, capped)).toBeUndefined();
  for (const omittedCharts of [-1, 1.1, Infinity, NaN, Number.MAX_SAFE_INTEGER]) {
    expect(apply(undefined, { ...full, omittedCharts }, opt)).toBeUndefined();
  }
});
