/** WHICH NAMES EACH COMMIT LANDED, and who holds a name where a path ends. */
import { describe, expect, it } from 'vitest';
import { NameLedger } from './ledger.js';
import type { LandedName } from './rule.js';

const column = (name: string, table = 'cells'): LandedName => ({ kind: 'column', name, table });
const held = (ledger: NameLedger, path: readonly string[], table = 'cells') => Object.fromEntries(ledger.held('column', table, path));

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
    expect([...ledger.held('table', 'ignored', ['s1', 's3'])]).toEqual([['t', ['s3']]]);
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
