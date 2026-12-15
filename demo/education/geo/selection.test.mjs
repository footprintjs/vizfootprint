import { expect, it } from 'vitest';
import { areaChoice, areas, regions, unspecified } from './selection.mjs';
import { barControls } from './outline.mjs';
import { initial } from '../measurements.mjs';
import { verify } from '../live/evidence.mjs';
import { comparisons } from '../live/comparisons.mjs';

const match = values => ({ encoding: { kind: 'match' }, rawValue: values ? { values } : null });

it('keeps canonical area keys, including a separate choice beside the map', () => {
  const picked = areaChoice(match(['RAK', 'Unlisted', 'UAQ']));
  expect(areas(picked)).toEqual(['Ras Al Khaimah', unspecified, 'Umm Al Quwain']);
  expect(regions(picked)).toEqual(['Ras Al Khaimah', 'Umm Al Quwain']);
  expect(areaChoice(match(null), { map: true, previous: picked })).toBe(unspecified);
  expect(areaChoice(match(null))).toBeNull();
  expect(areaChoice(match(['RAK']))).toBe('Ras Al Khaimah');
  expect(() => areaChoice(match(['Unknown']))).toThrow(RangeError);
});

it('rejects invented labels, duplicate names, ambiguous shapes or stale outlines before dispatch', () => {
  const bars = Object.entries({ Dubai: 51, 'Abu Dhabi': 22, Sharjah: 11, RAK: 4, Ajman: 3, UAQ: 1, Fujairah: 1, Unlisted: 3 })
    .map(([label, measure]) => ({ label, measure, selected: ['Sharjah', 'RAK'].includes(label) }));
  const check = selected => verify({ state: { ...initial('map'), selected }, bars });
  const both = { values: ['Sharjah', 'Ras Al Khaimah'] };
  const verified = check(both);
  expect(verified.selectedCount).toBe(15);
  expect(verified.selection).toEqual(['Sharjah', 'RAK']);
  expect(comparisons(verified, 'Compare my selection').differences).toContain('Sharjah minus RAK = 7');
  for (const bad of ['Sharjah', ['Sharjah'], undefined, { values: [] }, { values: ['Sharjah', 'RAK'] },
    { values: [...both.values, 'Sharjah'] }, { values: [...both.values, null] }, { ...both, exclude: true }]) {
    expect(() => check(bad)).toThrow(RangeError);
  }
});

it('applies the same area match on the added comparison and preserves single-choice breakdowns', () => {
  const emitted = [];
  const select = value => emitted.push(value);
  const event = match(['Dubai', 'RAK']);
  barControls('extra', 'emirate', initial('map'), select).onEmit(event);
  barControls('extra', 'year', initial('graduates'), select).onEmit(match(['2022', '2023']));
  expect(emitted).toEqual([{ values: ['Dubai', 'Ras Al Khaimah'] }]);
});
