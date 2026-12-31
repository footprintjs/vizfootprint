/** WHICH NAMES EACH COMMIT LANDED, and who holds a name where a path ends. */
import { describe, expect, it } from 'vitest';
import { NameLedger } from './ledger.js';
import type { LandedName } from './rule.js';

const column = (name: string, table = 'cells'): LandedName => ({ kind: 'column', name, table });
const cut = (...columns: string[]): LandedName[] => [{ kind: 'table', name: 't', table: 't' }, ...columns.map((name) => column(name, 't'))];
/** The commits that hold each column of a table there. */
const held = (ledger: NameLedger, path: readonly string[], table = 'cells') => Object.fromEntries([...ledger.held('column', table, path)].map(([name, { commitIds }]) => [name, commitIds]));

describe('a name is held by the act of the path that landed it last', () => {
  const ledger = new NameLedger();
  ledger.landed('s1', [column('a'), column('b'), column('a', 'other')]);
  ledger.landed('s2', [column('a')]);
  ledger.landed('s3', [{ kind: 'table', name: 't', table: 't' }]);
  it.each<[readonly string[], Record<string, readonly string[]>]>([
    [['s1', 's2', 's3'], { a: ['s2'], b: ['s1'] }],
    [['s1'], { a: ['s1'], b: ['s1'] }],
    [['s2'], { a: ['s2'] }], // s1 is on another path
    [['never'], {}],
    [[], {}],
  ])('where the path is %j: %j', (path, names) => expect(held(ledger, path)).toEqual(names));
  it('a column is held on its table, and a table wherever it is asked', () => {
    expect(held(ledger, ['s1', 's2'], 'other')).toEqual({ a: ['s1'] });
    expect([...ledger.held('table', 'ignored', ['s1', 's3'])]).toEqual([['t', { commitIds: ['s3'], gone: false }]]);
  });
});

describe('a table that is cut again starts without the columns of the one before', () => {
  const ledger = new NameLedger();
  ledger.landed('s1', cut('g', 'a', 'b'));
  ledger.landed('s2', [column('c', 't'), column('c')]);
  ledger.landed('s3', cut('g', 'a'));
  ledger.landed('s4', [column('b', 't')]);
  const gone = (path: readonly string[], table = 't') => [...ledger.held('column', table, path)].filter(([, its]) => its.gone).map(([name, { commitIds }]) => [name, ...commitIds]);
  it('so what it has not is gone, and held by the act that landed it all the same', () => {
    expect(gone(['s1', 's2', 's3'])).toEqual([['b', 's1'], ['c', 's2']]);
    expect(held(ledger, ['s1', 's2', 's3'], 't')).toEqual({ g: ['s3'], a: ['s3'], b: ['s1'], c: ['s2'] });
  });
  it('until it is landed again, and on that path and that table alone', () => {
    expect(gone(['s1', 's2', 's3', 's4'])).toEqual([['c', 's2']]);
    expect([gone(['s1', 's2']), gone(['s1', 's2', 's3'], 'cells')]).toEqual([[], []]);
  });
  it('and not while the new one is still being written, or where the engine refused it', () => {
    const writes = new NameLedger();
    writes.landed('s1', cut('a', 'b'));
    writes.landing('s2', cut('a'));
    const at = () => [...writes.held('column', 't', ['s1', 's2'])];
    expect(at()).toEqual([['a', { commitIds: ['s1', 's2'], gone: false }], ['b', { commitIds: ['s1'], gone: false }]]);
    writes.landed('s2', []);
    expect(at()).toEqual([['a', { commitIds: ['s1'], gone: false }], ['b', { commitIds: ['s1'], gone: false }]]);
  });
});

describe('while its values are being written', () => {
  it('the act before holds it too, for the write may fail', () => {
    const ledger = new NameLedger();
    ledger.landed('s1', [column('a')]);
    ledger.landing('s2', [column('a'), column('b')]);
    ledger.landing('s3', [column('a')]);
    expect(held(ledger, ['s1', 's2', 's3'])).toEqual({ a: ['s1', 's2', 's3'], b: ['s2'] });
    ledger.landed('s3', [column('a')]);
    expect(held(ledger, ['s1', 's2', 's3'])).toEqual({ a: ['s3'], b: ['s2'] });
    ledger.landed('s2', []); // the engine refused both
    ledger.landed('s3', []);
    expect(held(ledger, ['s1', 's2', 's3'])).toEqual({ a: ['s1'] });
  });
});

describe('where an older log does not show whether a step took a name', () => {
  it('those that may have kept it hold it beside the step, and the other names of the step are its own', () => {
    const ledger = new NameLedger();
    const [a, b] = [column('a'), column('b')];
    ledger.landed('s1', [a, b]);
    ledger.landed('s2', [a, b]);
    ledger.landed('s3', [{ ...a, beside: ['s1'] }, b]);
    expect(held(ledger, ['s1', 's2', 's3'])).toEqual({ a: ['s1', 's3'], b: ['s3'] });
    ledger.landing('s4', [a, b]);
    expect(held(ledger, ['s1', 's2', 's3', 's4'])).toEqual({ a: ['s1', 's3', 's4'], b: ['s3', 's4'] });
    ledger.landed('s4', [a, b]);
    expect(held(ledger, ['s1', 's2', 's3', 's4'])).toEqual({ a: ['s4'], b: ['s4'] });
  });
});
