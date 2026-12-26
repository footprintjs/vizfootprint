/** WHAT A PAGE'S KIND FILLS IN is the same whenever it is asked: at the act, and when its saved session is opened. */
import { describe, expect, it, vi } from 'vitest';
import type { BuiltinAnalysisContext } from '../context.js';
import type { CalculationKind } from './contract.js';
import { settledBy } from './settledBy.js';

type Given = { readonly builtin: string; readonly [option: string]: unknown };
const by = (settled: (record: any, context: BuiltinAnalysisContext) => unknown, record: Given, context: BuiltinAnalysisContext = {}) => // eslint-disable-line @typescript-eslint/no-explicit-any -- as a page in plain JavaScript writes it
  settledBy({ builtin: 'own', settled } as unknown as CalculationKind, record, context);
const REFUSED = 'the kind "own" may only fill in what a record leaves out (`settled`), and the same whenever it is asked: it changed ';

describe('a kind of a page fills in a record', () => {
  it('where it leaves something out, and what it answers is frozen', () => {
    const settled = by((record) => ({ window: 2, ...record }), { builtin: 'own', list: [1] });
    expect([settled, Object.isFrozen(settled['list' as never])]).toEqual([{ builtin: 'own', window: 2, list: [1] }, true]);
  });

  it('with what the dashboard knows, or with a number that it draws once', () => {
    const draw = vi.fn(() => 0.25);
    expect(by((record, { table }) => ({ table, seed: record.seed ?? draw(), ...record }), { builtin: 'own' }, { table: 'stops' })).toEqual({ builtin: 'own', table: 'stops', seed: 0.25 });
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it('or hands it back as it is, in whatever order, and an option that says nothing is one left out', () => {
    const record = Object.freeze({ builtin: 'own', by: undefined, at: 1 });
    expect(by((one) => one, record)).toBe(record);
    expect(by(({ at, ...rest }) => ({ at, ...rest, by: 'zone' }), record)).toEqual({ builtin: 'own', by: 'zone', at: 1 });
  });

  it.each([
    ['another value for what is there', (record: Given) => ({ ...record, at: Number(record['at']) + 1 }), '"at"'],
    ['a list in another order', (record: Given) => ({ ...record, list: [...(record['list'] as number[])].sort() }), '"list"'],
    ['less than is there', ({ builtin }: Given) => ({ builtin }), '"at", "list"'],
    ['something more each time', (record: Given) => ({ ...record, ...(record['first'] === undefined ? { first: 1 } : { second: 2 }) }), '"second"'],
    ['another number each time', (() => { let drawn = 0; return (record: Given) => ({ ...record, seed: ++drawn }); })(), '"seed"'],
    ['nothing the second time', (record: Given) => (record['first'] === undefined ? { ...record, first: 1 } : undefined), '"builtin", "at", "list", "first"'],
  ])('and is refused where it says %s', (_, settled, names) => {
    expect(() => by(settled, { builtin: 'own', at: 1, list: [3, 1] })).toThrow(REFUSED + names);
  });

  it.each([
    ['nothing can copy', () => ({ builtin: 'own', at: () => 1 }), 'could not be cloned'],
    ['goes round in a circle', (record: Given) => { const more: Record<string, unknown> = { ...record }; more['self'] = more; return more; }, 'circular'],
  ])('and is told so where it answers something that %s', (_, settled, why) => {
    expect(() => by(settled, { builtin: 'own' })).toThrow(new RegExp(`^the kind "own" could not answer \`settled\`: .*${why}`, 'u'));
  });

  it('and is left to the judge where it answers no record', () => {
    expect([by(() => undefined, { builtin: 'own' }), by(() => 'own', { builtin: 'own' })]).toEqual([undefined, 'own']);
  });
});
