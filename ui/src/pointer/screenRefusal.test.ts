import { expect, it, vi } from 'vitest';
import { createVizScreenContext, createVizScreenTools } from './index.js';
import { refusal } from './screenRefusal.js';

const plain = { ok: false, reason: 'context_too_large' };
const directory = { ...plain, retry: 'read_one_chart' };
const chart = { chart: 'c1', title: 'Teams', unit: 'people' };

it('copies only bounded directory facts and a known retry mode, never arbitrary tool extras', async () => {
  const source = { ...directory, charts: [{ ...chart, private: true }], secret: 'private' };
  const context = createVizScreenContext({ call: async () => source });
  const read = await context.read({ scope: 'private' });
  source.charts[0]!.title = 'rewritten';
  expect(read).toEqual({ ...directory, charts: [chart] });
  for (const retry of ['narrow_source', 'reduce_limit_or_filter'])
    expect(refusal({ ...plain, retry, secret: true })).toEqual({ ...plain, retry });
  expect(refusal({ ...directory, registered: 24, secret: true })).toEqual({ ...directory, registered: 24 });
  expect(refusal({ ...directory, registered: 25 })).toEqual(plain);
  expect(refusal({ ...directory, registered: 0 })).toEqual(plain);
  expect(refusal({ ...directory, registered: 0.5 })).toEqual(plain);
  expect(refusal({ ...directory, retry: 'unknown', charts: [chart] })).toEqual(plain);
  const get = vi.fn();
  for (const charts of [null, [null], [23], Array(25).fill(chart), [Object.defineProperty({ ...chart }, 'unit', { get })],
    [{}], [{ ...chart, chart: 'c25' }], [{ ...chart, chart: 'wrong' }], [{ ...chart, title: '' }],
    [{ ...chart, unit: 'x'.repeat(4097) }], [{ ...chart, title: 'x'.repeat(4097) }], [{ ...chart, title: '測'.repeat(2000) }]])
    expect(refusal({ ...directory, charts })).toEqual(plain);
  expect(get).not.toHaveBeenCalled();
});

it('enrolls only bounded public axis descriptions', () => {
  const binding = { viewId: 'teams', title: 'Teams', field: 'group', unit: 'people' };
  for (const bad of [{ xLabel: '' }, { xLabel: 'x'.repeat(161) }, { xLabel: 1 }, { binned: 1 }])
    expect(() => createVizScreenTools({ revision: () => 'r', charts: [{ ...binding, ...bad } as typeof binding] })).toThrow('Invalid screen axis');
});
