/** WHAT A DASHBOARD KNOWS FOR EVERY RECORD (`./context.ts`), which a kind that a page brought is handed too. */
import { expect, it } from 'vitest';
import { isFrozenToTheBottom } from '../../detach/index.js';
import { contextOf } from './context.js';

const definition = () => ({
  data: { stops: { key: 'id', absence: [{ field: 'state', states: ['present', 'late'] }] }, zones: {} },
  relations: [{ kind: 'many-to-one' as const, from: { table: 'stops', column: 'zone' }, to: { table: 'zones', column: 'id' } }],
});

it('is what the definition says, and nobody can change it at any depth', () => {
  const { data, relations } = definition();
  const context = contextOf(data, relations);
  expect(context).toEqual({ relations, absence: { stops: data.stops.absence }, keys: { stops: 'id' } });
  expect(Object.entries(context).filter(([, part]) => !isFrozenToTheBottom(part))).toEqual([]);
});

it('leaves the definition of whoever holds it as it was, also free to change', () => {
  const { data, relations } = definition();
  contextOf(data, relations);
  expect({ data, relations }).toEqual(definition());
  expect([data, data.stops.absence, data.stops.absence[0]!.states, relations, relations[0]!.from].map(Object.isFrozen)).toEqual(Array(5).fill(false));
});
