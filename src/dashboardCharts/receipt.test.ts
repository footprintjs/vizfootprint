import { expect, it, vi } from 'vitest';
import { CHART_REFUSALS, chartWhy, checkChartReceipt, dashboardChartTools, type ChartRecipe } from './index.js';

const compare = { id: 'heat', title: 'Energy', goal: 'compare', aggregate: 'mean',
  category: { field: 'type' }, measure: { field: 'energy' } } as const;
const recipes: readonly ChartRecipe[] = [compare];
const call = { name: 'viz.add_chart', args: { goal: 'compare' } };
const menu = { recipes, visible: [] };
const wire = { status: 'awaiting-viewer', id: 'heat', title: 'Energy', action: 'add', why: chartWhy('compare') };

it('checks the exact menu and wire text without executing getters or accepting final decisions', () => {
  const verify = (receipt: unknown) => checkChartReceipt(menu, call, receipt);
  expect(verify(wire)).toBe(true);
  expect(verify(Object.assign(Object.create(null), wire))).toBe(true);
  for (const reason of Object.values(CHART_REFUSALS)) expect(verify({ status: 'refused', reason })).toBe(true);
  const getter = vi.fn();
  for (const value of [null, 0, [], {}, { status: 'refused', reason: 'secret' },
    { ...wire, id: 'unknown' }, { ...wire, why: 'custom' }, { ...wire, title: 'changed' },
    { ...wire, approve: true }, { ...wire, status: 'applied' },
    { ...wire, [Symbol()]: 'extra' }, Object.defineProperty({ ...wire }, 'why', { enumerable: false }),
    Object.assign(Object.create({ toJSON: getter }), wire), Object.create(wire), Object.defineProperty({ ...wire }, 'id', { get: getter }),
    new Proxy({}, { ownKeys() { throw Error('out'); } }),
  ]) expect(verify(value)).toBe(false);
  expect(getter).not.toHaveBeenCalled();
  expect(checkChartReceipt(menu, { ...call, name: 'unknown' }, wire)).toBe(false);
  expect(checkChartReceipt({ ...menu, visible: ['heat'] }, call, wire)).toBe(false);
  expect(checkChartReceipt({ ...menu, visible: ['heat'], names: 'api-safe' },
    { name: 'remove_chart', args: { id: 'heat' } }, { ...wire, action: 'remove', why: chartWhy('remove') })).toBe(true);
});

it('explains signed measurements and refuses before or after a preview without truncating them', async () => {
  let value = 1;
  const commit = vi.fn(() => true);
  const state = { visible: [] as string[], revision: '1', rowsFor: () => [{ type: 'A', energy: value }] };
  const port = dashboardChartTools({ recipes, current: () => state, commit });
  const start = port.prepare(call.name, call.args);
  if (start.status !== 'ready') throw Error();
  expect(start.result).toEqual(wire);
  value = -1;
  expect(port.prepare(call.name, call.args)).toEqual({ status: 'refused', reason: CHART_REFUSALS.signed });
  expect((await start.approve()).status).toBe('refused');
  expect(commit).not.toHaveBeenCalled();
  state.visible.push('heat');
  expect(port.panels()[0]?.data).toBeNull();
});
