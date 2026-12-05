import { describe, expect, it } from 'vitest';
import { selectionForView } from '../../contract/selection.js';
import { seriesIdentities } from './identity.js';
import { forField, seriesSelection } from './selection.js';

// case | ordinary | opt-in: projected point, exact scalar; other fields ignored;
// identical spellings with distinct cells | one drawn line | no series action.
describe('one point per unambiguous data value', () => {
  it('keeps actual scalar types and declines values a point cannot carry', () => {
    const data = [
      { series: 'West' }, { series: 'West' }, {}, { series: '7', seriesValue: 7 }, { series: '7', seriesValue: '7' },
      { series: '7', seriesValue: 7 }, { series: 'false', seriesValue: false }, { series: 'null', seriesValue: null },
      { series: 'bad', seriesValue: Infinity }, { series: 'missing', seriesValue: undefined }, { series: 'object', seriesValue: {} },
    ];
    expect([...seriesIdentities(data)]).toEqual([['West', 'West'], ['7', null], ['false', false], ['null', null], ['bad', null], ['missing', null], ['object', null]]);
  });
  it('clears only the own point on the same field with the same typed value', () => {
    const state = selectionForView([{ viewId: 'v', kind: 'point', field: 'team', value: 7 }], 'v');
    const own = seriesSelection('team', state);
    expect(own.pick(7).rawValue).toBeNull();
    expect(own.pick('7').rawValue).toBe('7');
    expect(own.appearance(7)).toMatchObject({ selected: true, dim: false });
    expect(own.appearance('7')).toMatchObject({ selected: false, dim: true });
    expect(seriesSelection('slot', state).appearance(7)).toMatchObject({ selected: false, dim: false });
    expect(seriesSelection('team').pick(false).rawValue).toBe(false);
  });
  it('keeps exclusion polarity and ignores a clause the session marked unavailable here', () => {
    const state = selectionForView([{ viewId: 'v', kind: 'match', field: 'team', value: { values: ['A'], exclude: true } }], 'v');
    expect(seriesSelection('team', state).appearance('A')).toEqual({ selected: false, excluded: true, dim: true });
    expect(seriesSelection('team', state).appearance('B').dim).toBe(false);
    const narrowed = { ...state.clauses.get('v')!, narrowed: { column: 'team', reason: 'missing column' } };
    expect(forField({ ...state, clauses: new Map([['v', narrowed]]) }, 'team')?.clauses.size).toBe(0);
    expect(forField(undefined, 'team')).toBeUndefined();
    const compound = selectionForView([{
      viewId: 'other', kind: 'cell', field: 'team × slot',
      fields: ['team', 'slot'], value: [false, 'A']
    }], 'v');
    expect(forField(compound, 'team × slot')?.clauses.size).toBe(0);
  });
  it.each(['highlight', 'mirror', 'none', 'navigate'] as const)('reads the effective %s edge on its projected field', response => {
    const state = selectionForView([{ viewId: 'other', kind: 'point', field: 'original', value: true }], 'v', 'intersect', {
      default: 'none', views: [], edges: [{ id: 'edge', origin: 'declared', source: 'other', kind: 'point', target: 'v', response, mapping: [{ from: 'original', to: 'team' }] }],
    });
    const read = seriesSelection('team', state);
    expect(read.appearance(true).selected).toBe(response === 'mirror');
    expect(read.appearance(false).dim).toBe(response === 'highlight');
    expect(read.pick(true).rawValue).toBe(true);
  });
});
