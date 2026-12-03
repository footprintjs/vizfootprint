/**
 * `nearColumnsOf` — the columns a clause landed on a table is folded over so it
 * can travel any edge a relation explains (`session.ts` · `foldTravel`).
 *
 * | case | answer |
 * |---|---|
 * | the table is a relation's `from` end | its `from` column |
 * | the table is a relation's `to` end | its `to` column |
 * | two relations share a near column | that column once |
 * | a relation between two other tables | nothing from it |
 * | no relation | `[]` |
 */
import { describe, expect, it } from 'vitest';
import { nearColumnsOf } from './projectedRelations.js';

const rel = (from: string, fromColumn: string, to: string, toColumn: string) => ({ from: { table: from, column: fromColumn }, to: { table: to, column: toColumn } });

describe('nearColumnsOf', () => {
  const relations = [rel('sales', 'k', 'regions', 'k'), rel('sales', 'store', 'stores', 'id'), rel('returns', 'k', 'regions', 'k'), rel('orders', 'sku', 'sales', 'sku'), rel('sales', 'k', 'zones', 'k')];
  it.each([
    ['a table on both ends of several relations, in declaration order, each column once', 'sales', ['k', 'store', 'sku']],
    ['a table that is only ever the `to` end', 'regions', ['k']],
    ['a table one relation touches', 'stores', ['id']],
    ['a table no relation touches', 'products', []],
  ] as const)('%s', (_case, table, expected) => {
    expect(nearColumnsOf(relations, table)).toEqual(expected);
  });
  it('no relation declared: nothing to fold', () => {
    expect(nearColumnsOf([], 'sales')).toEqual([]);
  });
});
