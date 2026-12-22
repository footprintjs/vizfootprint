import { expect, it } from 'vitest';
import { clickEmission, pointEmission, sameValue, toggleInSetEmission } from './pressed.js';

const noon = new Date('2026-03-01T12:00:00.250Z'), near = new Date('2026-03-01T12:00:00.500Z'); // one second, two moments
const keep = (...values: readonly unknown[]) => ({ values, exclude: false }), leaveOut = (...values: readonly unknown[]) => ({ values, exclude: true });
const [point, match] = (['point', 'match'] as const).map((kind) => ({ kind, field: 'item' }));

it('finds a held value by its text, and a date by its moment', () => {
  for (const [held, value] of [['rye', 'rye'], ['7', 7], [7, '7'], [true, 'true'], [new Date(noon), noon], [noon.toISOString(), noon]]) expect(sameValue(held, value)).toBe(true);
  for (const [held, value] of [['rye', 'oat'], [near, noon], [near.toISOString(), noon], [noon, noon.toISOString()], ['soon', new Date(NaN)]]) expect(sameValue(held, value)).toBe(false);
  expect(sameValue(new Date(NaN), new Date(NaN))).toBe(true);
});

it('a plain press selects one value, lets the only one go, and takes a member out of what is left out', () => {
  expect(pointEmission('item', 7)).toEqual({ rawValue: 7, encoding: point });
  expect(clickEmission('item', 7, keep())).toEqual({ rawValue: 7, encoding: point });
  expect(clickEmission('item', 7, keep('7'))).toEqual({ rawValue: null, encoding: point });
  expect(clickEmission('item', 7, keep(7, 8))).toEqual({ rawValue: 7, encoding: point });
  expect(clickEmission('item', 7, leaveOut(8))).toEqual({ rawValue: 7, encoding: point });
  expect(clickEmission('item', 7, leaveOut('7', 8))).toEqual({ rawValue: { values: [8], exclude: true }, encoding: match });
  expect(clickEmission('item', 7, leaveOut(7))).toEqual({ rawValue: null, encoding: match });
});

it('a press that adds makes a set, takes a member out of it, and clears with the last', () => {
  expect(toggleInSetEmission('item', noon, keep(near))).toEqual({ rawValue: { values: [near, noon] }, encoding: match });
  expect(toggleInSetEmission('item', noon, keep(near, noon.toISOString()))).toEqual({ rawValue: { values: [near] }, encoding: match });
  expect(toggleInSetEmission('item', 7, keep(7))).toEqual({ rawValue: null, encoding: match });
  expect(toggleInSetEmission('item', 7, leaveOut(8))).toEqual({ rawValue: { values: [8, 7], exclude: true }, encoding: match });
});
