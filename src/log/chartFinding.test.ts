import { expect, it } from 'vitest';
import { findingsByView, readFinding, storedFinding } from './chartFinding.js';

it('admits detached typed targets and bounded Unicode labels', () => {
  const ids = ['a', 'a', 'b'];
  const parsed = readFinding({ kind: 'marks', rowIds: ids, label: '😀'.repeat(80) });
  ids.length = 0;
  expect(parsed).toMatchObject({ rowIds: ['a', 'b'] });
  for (const input of [null, 'note', [], {}, { kind: 'remove', id: '' }, { kind: 'marks', rowIds: ['a'], label: '😀'.repeat(81) },
    ...[undefined, [], [null], [1]].map(rowIds => ({ kind: 'marks', label: 'group', rowIds })),
    { kind: 'marks', label: 'group', rowIds: ['x'], value: 2 }, { kind: 'marks', label: 'group', rowIds: ['x'], field: 'x' },
    ...[{}, { field: 'x', value: null }, {field: 'x', value: Infinity }].map(rest => ({ kind: 'marks', label: 'group', ...rest })),
    ...[{axis: 'z', at: 2}, {axis: 'x', at: NaN}, {axis: 'y', at: ''}].map(rest => ({kind: 'line', field: 'x', label: 'ref', ...rest})),
    ...[{from: 3, to: 2}, {from: 2, to: 'a'}, {from: '', to: 'b'}, {from: 'a', to: NaN}].map(rest => ({kind: 'band', axis: 'x', field: 'x', label: 'ref', ...rest})),
    {kind: 'other', field: 'x', axis: 'y', label: 'ref'}]) expect(readFinding(input)).toBeUndefined();
  for (const value of [0, false, '']) expect(readFinding({kind: 'marks', field: 'x', value, label: 'value'})).toMatchObject({value});
  expect(readFinding({kind: 'line', field: 'x', at: 'north', axis: 'x', label: 'place'})).toMatchObject({at: 'north'});
  expect(storedFinding({})).toBeUndefined();
  expect(findingsByView([]).size).toBe(0);
});
