// @vitest-environment node
import { expect, it } from 'vitest';
import { clauseFromWire, matchesClause } from 'vizfootprint/data';
import { clausePredicate } from './clause.js';

it('does not apply a filter to a row from a table with no such column', () => {
  const match = clausePredicate('point', 'region', 'West');
  expect(match({ region: 'West' })).toBe(true);
  expect(match({ region: 'East' })).toBe(false);
  expect(match({ category: 'East' })).toBe(true);
});

it('answers every clause as the engine does, for cells of every kind, and keeps a row without the column', () => {
  const day = new Date('2026-03-01T00:00:00Z');
  const cells = [day, '2026-03-01', 'West', 1, '1', true, NaN, null, undefined, new Date(NaN)];
  const values = [new Date(day), day.toISOString(), '2026-03-01', 'West', 1, '1', true, null];
  const asks = [
    ...values.map(value => ['point', 'a', value] as const),
    ...values.flatMap(value => [false, true].map(exclude => ['match', 'a', { values: [value], exclude }] as const)),
    ['match', 'a', { values: [] }] as const, ['match', 'a', { values: [], exclude: true }] as const, ['match', 'a', null] as const,
    ['interval', 'a', ['2026-03-01', '2026-03-02']] as const,
    ...values.map(value => ['cell', 'a and b', [value, [0, 2]], ['a', 'b']] as const),
    ...values.map(value => ['neighbourhood', 'a and b', { seed: value, derivation: 'ego', hops: 1, ids: [value, 1] }, ['a', 'b']] as const),
  ];
  for (const [kind, field, value, fields] of asks) {
    const test = clausePredicate(kind, field, value, fields);
    const clause = clauseFromWire(kind, field, value, fields);
    for (const a of cells) for (const b of [1, 5, day]) expect(test({ a, b }), `${kind} ${JSON.stringify(value)} on ${String(a)}, ${String(b)}`).toBe(matchesClause({ a, b }, clause));
    expect(test({ other: 1 })).toBe(true);
  }
  // each side of a cell judges its own column
  expect(clausePredicate('cell', 'a and b', [day, 1], ['a', 'b'])({ a: day })).toBe(true);
  expect(clausePredicate('cell', 'a and b', [day, 1], ['a', 'b'])({ b: 2 })).toBe(false);
});
