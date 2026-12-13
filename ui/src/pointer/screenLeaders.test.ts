import { expect, it, vi } from 'vitest';
import { screenLeaders } from '../screen/index.js';

const chart = { chart: 'c1', unit: 'people', omitted: 0 };
const charts = [chart, { ...chart, chart: 'c2' }];
const row = { chart: 'c1', measure: 8, mark: '1', label: 'North' };
const read = { ok: true, snapshot: 'fresh', charts, marks: [row] };

it('preserves tied maxima in displayed order within one chart, including negative-valued measurements', () => {
  const marks = [
    { ...row, measure: -7 },
    { ...row, mark: '2', measure: -3, label: 'East' },
    { ...row, mark: '3', measure: -3, label: 'South' },
    { ...row, mark: '4', measure: -3.0000000000000004, label: 'West' },
    { ...row, mark: '5', chart: 'c2', measure: 70 },
  ];
  expect(screenLeaders({ ...read, marks }, 'c1')).toEqual({
    ok: true, snapshot: 'fresh', chart: 'c1', unit: 'people', measure: -3,
    leaders: [{ mark: '2', label: 'East' }, { mark: '3', label: 'South' }],
  });
  expect(screenLeaders(read, 'c1')).toMatchObject({ ok: true, leaders: [{ mark: '1', label: 'North' }] });
});

it('does not infer a global lead from a delta, page, missing count or omitted row', () => {
  for (const update of [{ kind: 'delta' }, { charts: [{ ...chart, offset: 0 }] },
    { charts: [{ ...chart, omitted: 1 }] }, { charts: [{ ...chart, omitted: undefined }] }])
    expect(screenLeaders({ ...read, ...update }, 'c1')).toEqual({ ok: false, reason: 'incomplete' });
});

it('refuses empty, malformed, duplicate, oversized or unknown chart reads without executing value getters', () => {
  const get = vi.fn(() => 100);
  for (const update of [
    { ok: false }, { snapshot: '' }, { charts: null }, { charts: new Array(25) },
    { charts: [chart, chart] }, { charts: [null] }, { charts: [{ ...chart, unit: '' }] },
    { marks: null }, { marks: new Array(25) }, { marks: [] }, { marks: [null] },
    ...[{ chart: undefined }, { measure: NaN }, { label: '' }, { mark: '' }].map(patch => ({ marks: [{ ...row, ...patch }] })),
    { marks: [Object.defineProperty({ ...row }, 'measure', { get })] }, { marks: [row, row] },
    { marks: [row, { ...row, mark: 'other' }] },
  ]) expect(screenLeaders({ ...read, ...update }, 'c1')).toEqual({ ok: false, reason: 'unavailable' });
  for (const invalid of ['', 'c3']) expect(screenLeaders(read, invalid).ok).toBe(false);
  expect(get).not.toHaveBeenCalled();
});
