/**
 * A check a note already carries: kept, or why not, judged as the door judges.
 *
 * | stored ref                                   | tables          | fault        |
 * |----------------------------------------------|-----------------|--------------|
 * | commit, claim 3, words "3 orders"            | any             | none         |
 * | no claim                                     | —               | none         |
 * | no claim, served `claim-not-read`            | —               | unreadable   |
 * | bookmark / saved selection with a claim      | —               | target       |
 * | claim on table "gone"                        | [orders]        | table-gone   |
 * | claim naming no table                        | [orders, stores]| no-table     |
 * | claim naming no table                        | not known       | none         |
 * | claim 3, words "5 orders"                    | —               | mismatch     |
 */
import { describe, expect, it } from 'vitest';
import { storedCheckFault } from './storedCheck.js';

const rows = (value: number, table?: string) => ({ measure: 'rows' as const, value, ...(table !== undefined ? { table } : {}) });

describe('storedCheckFault', () => {
  it('none when the door would keep it, or there is no check', () => {
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3) }, '3 orders', ['orders'])).toBeUndefined();
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3, 'stores') }, '3 orders', ['orders', 'stores'])).toBeUndefined();
    expect(storedCheckFault({ span: [0, 8], commit: 's1' }, '3 orders')).toBeUndefined();
    expect(storedCheckFault({ span: [0, 8], commit: 's1', check: { status: 'cites' } }, '3 orders')).toBeUndefined();
  });
  it('a check that cannot be read, on the wrong target, on a table gone, naming none of several, or the words disagree', () => {
    expect(storedCheckFault({ span: [0, 8], commit: 's1', check: { status: 'not-checked', reason: 'claim-not-read' } }, '3 orders')).toEqual({ kind: 'unreadable' });
    expect(storedCheckFault({ span: [0, 8], bookmark: 'b1', claim: rows(3) }, '3 starts')).toEqual({ kind: 'target', value: 3, target: 'bookmark' });
    expect(storedCheckFault({ span: [0, 8], saved: 'p1', claim: rows(3) }, '3 coast')).toEqual({ kind: 'target', value: 3, target: 'saved selection' });
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3, 'gone') }, '3 orders', ['orders'])).toEqual({ kind: 'table-gone', value: 3, table: 'gone' });
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3) }, '3 orders', ['orders', 'stores'])).toEqual({ kind: 'no-table', value: 3 });
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3) }, '3 orders')).toBeUndefined(); // the tables not known: not judged here
    expect(storedCheckFault({ span: [0, 8], commit: 's1', claim: rows(3) }, '5 orders')).toEqual({ kind: 'mismatch', value: 3 });
  });
});
