/**
 * WHAT A GROUP VALUE IS, and the list the frame fold makes of a `group`
 * channel: always a list of its groups, whatever the column's type, so a
 * number or date column keeps one group in one place under a filter.
 *
 * | case                                   | the fold of `group`                                 |
 * |----------------------------------------|-----------------------------------------------------|
 * | text, number, date or boolean column   | a categorical list of its groups, sorted            |
 * | a number column, in any row order      | the same list: numbers ascending, as numbers        |
 * | two layers                             | one list over both                                  |
 * | no cell names a group                  | no entry                                            |
 * | an independent group channel           | independent, no list                                |
 * | the `kind` of a network's edges        | the same list, whatever its type                    |
 * | `kind` on any other layer              | as any channel, by its type                         |
 */
import { describe, expect, it } from 'vitest';
import { frameDomains } from './frame.js';
import { GROUP_CHANNEL, groupList, groupValueOf, KIND_CHANNEL } from './groupValues.js';

describe('a group value', () => {
  it.each([
    ['text', 'East', { kind: 'group', id: 's:East', name: 'East', value: 'East' }],
    ['a number', 2024, { kind: 'group', id: 'n:2024', name: '2024', value: 2024 }],
    ['minus zero, the same value as zero', -0, { kind: 'group', id: 'n:0', name: '0', value: -0 }],
    ['a bigint', 7n, { kind: 'group', id: 'i:7', name: '7', value: 7n }],
    ['a boolean', true, { kind: 'group', id: 'b:true', name: 'true', value: true }],
    ['null', null, { kind: 'absent' }],
    ['undefined', undefined, { kind: 'absent' }],
    ['empty text', '', { kind: 'empty' }],
    ['blank text', ' ', { kind: 'empty' }],
    ['NaN', Number.NaN, { kind: 'unplaceable', name: 'NaN' }],
    ['minus infinity', Number.NEGATIVE_INFINITY, { kind: 'unplaceable', name: '-Infinity' }],
    ['an invalid date', new Date('nope'), { kind: 'unplaceable', name: 'Invalid Date' }],
    ['an object', { a: 1 }, { kind: 'refused', name: '{"a":1}' }],
    ['an array', [1], { kind: 'refused', name: '[1]' }],
  ])('%s', (_case, cell, value) => {
    expect(groupValueOf(cell)).toEqual(value);
  });

  it('a date is a group by its instant, named as the library writes a date', () => {
    const at = new Date('2024-01-01T00:00:00.000Z');
    expect(groupValueOf(at)).toEqual({ kind: 'group', id: `d:${String(at.getTime())}`, name: '2024-01-01T00:00:00.000Z', value: at });
    expect(groupValueOf(new Date(at.getTime()))).toMatchObject({ id: `d:${String(at.getTime())}` });
  });
});

describe('a list of groups', () => {
  it.each([
    ['numbers ascending, as numbers, in any row order', [2024, 9, 2023, 9], ['9', '2023', '2024']],
    ['dates ascending', [new Date(2000), new Date(1000)], [new Date(1000).toISOString(), new Date(2000).toISOString()]],
    ['text by code unit', ['b', 'a', 'B'], ['B', 'a', 'b']],
    ['what is no group left out', [null, '', Number.NaN, { a: 1 }, 'x'], ['x']],
    ['two values that print alike kept as one name', ['1', 1], ['1']],
  ])('%s', (_case, cells, names) => {
    expect(groupList(cells)).toEqual(names);
  });
});

describe('the frame fold of the group channel: always a list', () => {
  it.each([
    ['number', [2024, 2023, 2024], ['2023', '2024']],
    ['date', [new Date('2024-01-01T00:00:00.000Z'), new Date('2023-01-01T00:00:00.000Z')], ['2023-01-01T00:00:00.000Z', '2024-01-01T00:00:00.000Z']],
    ['string', ['West', 'East'], ['East', 'West']],
    ['boolean', [true, false], ['false', 'true']],
  ] as const)('a %s column folds as a list of its groups, never a span', (type, values, domain) => {
    const frame = frameDomains([{ layerId: 'v', chartKind: 'bar', channels: { [GROUP_CHANNEL]: { type, values } } }]);
    expect(frame[GROUP_CHANNEL]).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain });
  });

  it('one list over every layer binding the channel', () => {
    const frame = frameDomains([
      { layerId: 'a', chartKind: 'bar', channels: { group: { type: 'number', values: [2024] } } },
      { layerId: 'b', chartKind: 'bar', channels: { group: { type: 'number', values: [2023] } } },
    ]);
    expect(frame['group']).toMatchObject({ domain: ['2023', '2024'] });
  });

  it('no entry where no cell names a group', () => {
    expect(frameDomains([{ layerId: 'v', chartKind: 'bar', channels: { group: { type: 'number', values: [null, Number.NaN] } } }])).toEqual({});
  });

  it('an independent group channel stays independent, with no list', () => {
    expect(frameDomains([{ layerId: 'v', chartKind: 'bar', channels: { group: { type: 'number', values: [1] } } }], { group: { mode: 'independent' } })['group']).toEqual({ mode: 'independent', guide: 'per-layer' });
  });
});

describe('the frame fold of the kind channel, on the layer of a network\'s edges', () => {
  const ends = { sourceX: { type: 'number', values: [0] } } as const;
  const fold = (type: 'number' | 'string' | 'boolean' | 'date', values: readonly unknown[], more: object = ends) =>
    frameDomains([{ layerId: 'e', chartKind: 'line', channels: { ...more, [KIND_CHANNEL]: { type, values } } }])[KIND_CHANNEL];

  it.each([
    ['string', ['config', 'call', '', null, 'config'], ['call', 'config']],
    ['number', [3, 1, Number.NaN, 3, 20], ['1', '3', '20']],
    ['boolean', [true, false], ['false', 'true']],
    ['date', [new Date(1000), new Date(0)], [new Date(0).toISOString(), new Date(1000).toISOString()]],
  ] as const)('a %s column is a sorted list, as groups are', (type, values, domain) => {
    expect(fold(type, values)).toEqual({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain });
  });

  it.each(['source', 'target', 'sourceX'])('knows the edges by their %s alone, because a chart that finds the places binds no position', (end) => {
    expect(fold('number', [3, 1], { [end]: { type: 'number', values: [7] } })).toMatchObject({ scale: 'categorical', domain: ['1', '3'] });
  });

  it('takes nothing from a layer that is not the edges, and is no entry with nothing in it', () => {
    expect(fold('string', [null, ' '])).toBeUndefined();
    const frame = frameDomains([
      { layerId: 'nodes', channels: { x: { type: 'number', values: [1] }, kind: { type: 'string', values: ['oven'] } } },
      { layerId: 'edges', channels: { ...ends, kind: { type: 'string', values: ['call'] } } },
    ]);
    expect(frame['kind']).toMatchObject({ domain: ['call'] });
  });

  it('leaves the channel of that name on any other chart as it was', () => {
    expect(fold('number', [3, 1], {})).toMatchObject({ scale: 'quantitative', domain: [1, 3] });
  });
});
