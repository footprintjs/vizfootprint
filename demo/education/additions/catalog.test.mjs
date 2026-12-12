import { expect, it, vi } from 'vitest';
import { initial } from '../measurements.mjs';
import { extraChartId, extraChartPort } from './catalog.mjs';

function comparison(tab, patch = {}) {
  const state = { ...initial(tab), ...patch, extra: extraChartId(tab) };
  const [{ data }] = extraChartPort(state).panels();
  expect(data).toMatchObject({ goal: 'compare', aggregate: 'observed', omitted: 0 });
  return data;
}

it('compares both genders on the same five years even with only female ICT graduates in focus', () => {
  const { bars, groups, title } = comparison('graduates', { field: 'ict', metric: 'female', selected: '2023' });
  expect(title).toContain('ICT');
  expect(groups).toEqual(['Female', 'Male']);
  expect(bars.map(({ category, group, count }) => [category, group, count])).toEqual([
    ['2020', 'Female', 1477], ['2020', 'Male', 1738],
    ['2021', 'Female', 1792], ['2021', 'Male', 2392],
    ['2022', 'Female', 2327], ['2022', 'Male', 2827],
    ['2023', 'Female', 2336], ['2023', 'Male', 2569],
    ['2024', 'Female', 3019], ['2024', 'Male', 3105],
  ]);
  expect(comparison('graduates').bars.map(bar => bar.count)).toEqual([
    24700, 27620, 24096, 31317, 27628, 30894, 32196, 30324, 36363, 32678,
  ]);
});

it('uses the entire register as denominator, including the three without an emirate', () => {
  const { bars, measure, title } = comparison('map', { selected: 'Dubai' });
  expect(title).toContain('96');
  expect(measure.unit).toBe('%');
  expect(bars.map(({ category, count }) => [category, count])).toEqual([
    ['Dubai', 53.125], ['Abu Dhabi', 2200 / 96], ['Sharjah', 1100 / 96],
    ['RAK', 400 / 96], ['Ajman', 3.125], ['UAQ', 100 / 96], ['Fujairah', 100 / 96], ['Unlisted', 3.125],
  ]);
  expect(bars.reduce((sum, bar) => sum + bar.count, 0)).toBeCloseTo(100, 10);
});

it('divides students by teachers separately in each sector even when one school sector is selected', () => {
  const { bars } = comparison('schools', { metric: 'schools', selected: 'Private' });
  expect(bars.map(({ category, count }) => [category, count])).toEqual([
    ['Public', 287725 / 23146], ['Private', 793295 / 46870],
  ]);
});

it.each([
  ['schools', 'students-per-teacher'],
  ['graduates', 'graduates-by-gender'],
  ['map', 'institution-share'],
])('changes only the approved %s comparison, then offers its removal', async (tab, id) => {
  const commit = vi.fn(() => true);
  const state = { ...initial(tab), cursor: 5, extra: null };
  const add = extraChartPort(state, commit);
  expect(add.tools.map(tool => tool.name)).toEqual(['add_chart']);
  expect(add.panels()).toEqual([]);
  const held = add.prepare('add_chart', { goal: 'compare' });
  expect(held.result).toMatchObject({ status: 'awaiting-viewer', action: 'add', id });
  expect(commit).not.toHaveBeenCalled();
  const result = await held.approve();
  expect(result.status).toBe('applied');
  expect(commit).toHaveBeenCalledWith({ revision: '5', id, action: 'add', before: [], after: [id] });
  expect((await held.approve()).status).toBe('refused');

  const remove = extraChartPort({ ...state, cursor: 6, extra: result.change.after[0] }, commit);
  expect(remove.tools.map(tool => tool.name)).toEqual(['remove_chart']);
  expect(remove.panels()).toHaveLength(1);
  const declined = remove.prepare('remove_chart', { id });
  expect(declined.decline()).toEqual({ status: 'declined' });
  expect((await declined.approve()).status).toBe('refused');
  expect(commit).toHaveBeenCalledTimes(1);
  const removed = await remove.prepare('remove_chart', { id }).approve();
  expect(removed.status).toBe('applied');
  expect(commit).toHaveBeenLastCalledWith({ revision: '6', id, action: 'remove', before: [id], after: [] });
});

it('retires pending proposals and visible data when the picture changes', async () => {
  let active = true;
  const commit = vi.fn(() => true);
  const state = initial('schools');
  const add = extraChartPort(state, commit, () => active);
  const remove = extraChartPort({ ...state, extra: 'students-per-teacher' }, commit, () => active);
  const pending = [add.prepare('add_chart', { goal: 'compare' }), remove.prepare('remove_chart', { id: 'students-per-teacher' })];
  active = false;
  for (const held of pending) expect((await held.approve()).status).toBe('refused');
  expect(commit).not.toHaveBeenCalled();
  expect(add.tools).toEqual([]);
  expect(remove.panels()).toEqual([]);
  active = true;
  state.cursor++;
  expect(add.tools).toEqual([]);
});

it('rejects stale or foreign chart IDs, unknown datasets and writes without an actual host', async () => {
  const state = initial('map');
  for (const extra of ['graduates-by-gender', 'constructor', 0, '', false, []]) {
    expect(() => extraChartPort({ ...state, extra })).toThrow(RangeError);
  }
  expect(() => extraChartPort({ ...state, tab: 'constructor' })).toThrow(RangeError);
  expect(() => extraChartPort({ ...initial('graduates'), field: 'other' })).toThrow(RangeError);
  expect(() => extraChartPort({ ...state, cursor: -1 })).toThrow(RangeError);
  const readOnly = extraChartPort(state);
  expect(readOnly.prepare('add_chart', { goal: 'compare', id: 'students-per-teacher' }).status).toBe('refused');
  expect((await readOnly.prepare('add_chart', { goal: 'compare', id: 'institution-share' }).approve()).status).toBe('refused');
});
