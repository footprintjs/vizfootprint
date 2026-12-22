import { describe, expect, it } from 'vitest';
import * as owner from 'vizfootprint/selection';
import { typedBarSet } from '../charts/barSelection.js';
import { sameValue, setAsDrawn } from './heldValues.js';
import { clickEmission, toggleInSetEmission, togglePointEmission } from './pointSelect.js';
import { inSet, markClass } from './useSelection.js';

const noon = new Date('2026-03-01T12:00:00.250Z');
const near = new Date('2026-03-01T12:00:00.500Z'); // the same text as `noon`: String(date) stops at the second
const iso = noon.toISOString();
const keep = (...values: readonly unknown[]) => ({ values, exclude: false });

describe('a held value and the value a mark stands for', () => {
  it.each<[string, unknown, unknown, boolean]>([
    ['text', 'North', 'North', true], ['other text', 'North', 'South', false],
    ['a number by its text', 7, '7', true], ['text for a number', '7', 7, true], ['true and its text', true, 'true', true],
    ['two Date objects of one moment', new Date(noon), noon, true], ['two moments in one second', near, noon, false],
    ['ISO text for a date', iso, noon, true], ['ISO text for another moment', near.toISOString(), noon, false],
    ['the label of a date', String(noon), noon, true], ['two invalid dates', new Date(NaN), new Date(NaN), true],
    ['words for an invalid date', 'soon', new Date(NaN), false],
    ['a date for ISO text: a text cell is text', noon, iso, false],
  ])('%s', (_name, held, value, same) => expect(sameValue(held, value)).toBe(same));
});

it('asks the one owner of the rule, which a drawing with no chart asks too', () => {
  expect([sameValue, clickEmission, toggleInSetEmission]).toEqual([owner.sameValue, owner.clickEmission, owner.toggleInSetEmission]);
});

it('presses and Shift presses tell two dates of one second apart', () => {
  expect(clickEmission('at', noon, keep(near)).rawValue).toBe(noon);
  expect(clickEmission('at', noon, keep(iso)).rawValue).toBeNull();
  expect(clickEmission('at', noon, keep(iso, near)).rawValue, 'one of several is kept alone').toBe(noon);
  expect(toggleInSetEmission('at', noon, keep(near)).rawValue).toEqual({ values: [near, noon] });
  expect(toggleInSetEmission('at', noon, keep(near, iso)).rawValue).toEqual({ values: [near] });
  expect(togglePointEmission('at', noon, iso).rawValue).toBeNull();
  expect(togglePointEmission('at', noon, null).rawValue).toBe(noon);
  expect(inSet(noon, keep(iso))).toBe(true);
  expect(markClass(noon, keep(near))).toBe('');
});

describe('a set by the names marks are drawn under', () => {
  const rows = [{ name: 'noon', cell: noon }, { name: 'near', cell: near }, { name: 'North', cell: 'North' }, { name: 'never', cell: new Date(NaN) }];

  it('names each held date, and leaves every other value as it is held', () => {
    expect(setAsDrawn(keep(iso, 7, 'North', near), rows).values).toEqual(['noon', iso, 7, 'North', 'near']);
    expect(setAsDrawn({ values: [noon], exclude: true }, rows)).toEqual({ values: ['noon'], exclude: true });
  });

  it('drops a held date no mark stands for: its text could name another', () => {
    expect(setAsDrawn(keep(new Date(0), new Date(NaN)), rows).values).toEqual([]);
  });

  it('names every mark of one moment', () => {
    expect(setAsDrawn(keep(noon), [{ name: 'a', cell: noon }, { name: 'b', cell: new Date(noon) }, { name: 'b', cell: noon }]).values).toEqual(['a', 'b']);
  });

  it('is the same set where nothing is held or no mark stands for a date', () => {
    for (const [set, over] of [[keep(), rows], [keep(noon), [{ name: String(noon), cell: String(noon) }, { name: 'x' }]], [keep(noon), [{ name: 'never', cell: new Date(NaN) }]]] as const) {
      expect(setAsDrawn(set, over)).toBe(set);
    }
  });
});

it('a bar set keeps a date in either spelling, and drops a value of another kind under the same name', () => {
  const rows = [{ name: iso, cell: noon }, { name: '7', cell: 7 }];
  expect(typedBarSet(keep(iso, noon, 7, '7', 'elsewhere'), rows).values).toEqual([iso, noon, 7, 'elsewhere']);
  // the text of a date is not the date, and a date is not the text cell it reads like
  expect(typedBarSet(keep(String(noon)), [{ name: String(noon), cell: noon }]).values).toEqual([]);
  expect(typedBarSet(keep(noon), [{ name: String(noon), cell: String(noon) }]).values).toEqual([]);
});
