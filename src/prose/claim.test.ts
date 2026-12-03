/**
 * The door rules of a ref's claim (./claimDoor.ts, called by ./validate.ts)
 * and the digit rule (./claim.ts · spanDigitsAgree). Every refusal has its own
 * sentence; none of them prints text the caller sent.
 *
 * | case                                             | today (3.1.0)                         | after                                   |
 * |--------------------------------------------------|---------------------------------------|-----------------------------------------|
 * | a ref with a well-formed claim                   | admitted, the claim kept as unknown data | admitted, the claim a typed field     |
 * | claim not a record                               | admitted                              | `claim`                                 |
 * | claim on a saved selection                       | admitted                              | `claim-saved`                           |
 * | unknown measure                                  | admitted                              | `claim-measure`                         |
 * | value -1, 1.5, "3", NaN, 2^53                    | admitted                              | `claim-value`                           |
 * | digits in the span disagree with the value       | admitted                              | `claim-digits`                          |
 * | table not a string                               | admitted                              | `claim-table` (must be a table name)    |
 * | table the dashboard does not hold                | admitted                              | `claim-table` (lists the tables)        |
 * | no table on a dashboard with several             | admitted                              | `claim-table` (name one)                |
 * | no table on a dashboard with one; tables unknown | admitted                              | admitted                                |
 */
import { describe, expect, it } from 'vitest';
import { spanDigitsAgree } from './claim.js';
import { validateProseRecord, type ProseWorld } from './validate.js';

const WORLD: ProseWorld = { tables: ['sales'] };
const judge = (ref: Record<string, unknown>, text = 'There are 8 orders.', world: ProseWorld = WORLD) =>
  validateProseRecord('note:n1', 'caption', { text, author: { kind: 'human' }, refs: [{ span: [10, 18], commit: 's1', ...ref }] }, world).map((p) => [p.rule, p.sentence]);
const rows = (value: unknown, extra: Record<string, unknown> = {}) => ({ claim: { measure: 'rows', value, ...extra } });

describe('the door admits a well-formed claim', () => {
  it('on a commit ref and a bookmark ref; with no table on a one-table dashboard, or when the tables are not known', () => {
    expect(judge(rows(8))).toEqual([]);
    expect(judge(rows(8, { table: 'sales' }))).toEqual([]);
    expect(validateProseRecord('note:n1', 'caption', { text: '8', author: { kind: 'human' }, refs: [{ span: [0, 1], bookmark: 'b1', claim: { measure: 'rows', value: 8 } }] }, WORLD)).toEqual([]);
    expect(judge(rows(8), undefined, {})).toEqual([]);
  });
});

describe('each refusal in its own sentence', () => {
  it('claim is not a record', () => {
    for (const claim of [null, 3, 'rows', [8]]) expect(judge({ claim })).toEqual([['claim', '"note:n1".caption.refs[0].claim must be a record { measure, value, table? }']]);
  });
  it('a claim on a saved selection, which has no position', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '8 orders', author: { kind: 'human' }, refs: [{ span: [0, 1], saved: 'p1', claim: { measure: 'rows', value: 8 } }] }, WORLD).map((p) => [p.rule, p.sentence])).toEqual([
      ['claim-saved', '"note:n1".caption.refs[0] carries a claim but cites a saved selection, which has no position to count at — cite a commit or a bookmark instead'],
    ]);
  });
  it('an unknown measure — the caller\'s word is not printed', () => {
    expect(judge({ claim: { measure: 'sum <b>', value: 8 } })).toEqual([['claim-measure', '"note:n1".caption.refs[0].claim.measure must be one of rows']]);
  });
  it('a value that is not a non-negative safe integer', () => {
    for (const value of [-1, 1.5, '8', Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53, undefined]) {
      expect(judge(rows(value))).toEqual([['claim-value', '"note:n1".caption.refs[0].claim.value must be a whole number from 0 to 9007199254740991']]);
    }
  });
  it('a span whose digits disagree with the value', () => {
    expect(judge(rows(3))).toEqual([['claim-digits', '"note:n1".caption.refs[0] claims 3, but the digits in its span disagree — the span must hold 3 among its numbers, or no digit at all']]);
  });
  it('a table that is not a name, one the dashboard does not hold, and none on a dashboard with several', () => {
    expect(judge(rows(8, { table: 7 }))).toEqual([['claim-table', '"note:n1".caption.refs[0].claim.table must be a table name']]);
    expect(judge(rows(8, { table: 'secret‮' }))).toEqual([['claim-table', '"note:n1".caption.refs[0].claim.table names a table the dashboard does not hold — the tables are sales']]);
    expect(judge(rows(8), undefined, { tables: ['sales', 'stock'] })).toEqual([['claim-table', '"note:n1".caption.refs[0] claims a count of rows but names no table, and the dashboard holds 2 tables — name one of sales, stock in claim.table']]);
  });
  it('every problem of one claim is named, each once', () => {
    expect(judge({ saved: 'p1', commit: undefined, claim: { measure: 'mean', value: -2, table: 'x' } }).map(([rule]) => rule)).toEqual(['claim-saved', 'claim-measure', 'claim-value', 'claim-table']);
  });
  it('a span outside the text is refused by its own rule, and the digit rule does not read past the text', () => {
    expect(validateProseRecord('note:n1', 'caption', { text: '8', author: { kind: 'human' }, refs: [{ span: [0, 9], commit: 's1', claim: { measure: 'rows', value: 3 } }] }, WORLD).map((p) => p.rule)).toEqual(['ref-span']);
  });
});

describe('THE DIGIT RULE', () => {
  // span text | value | agrees
  const CASES: readonly (readonly [string, number, boolean])[] = [
    ['three orders', 3, true], // no digit: the library does not read words
    ['8 orders', 8, true],
    ['8 orders', 9, false],
    ['1,234 rows', 1234, true], // a comma between digits groups them
    ['1 234 rows', 1234, true], // so does a space
    ['1,234 rows', 234, false],
    ['3, 4 and 5', 4, true], // ", " is not between two digits: three runs, one is 4
    ['3, 4 and 5', 34, false],
    ['up 2.5 to 12', 12, true],
    ['007', 7, false], // written in decimal, the value is "7"
    ['0 left', 0, true],
    ['in 2026, 14 orders', 14, true], // one run must equal — a year beside it does not matter
    ['in 2026, 14 orders', 202614, false], // ", " is a comma then a space: not between two digits
    ['١٤ طلبًا', 14, true], // digits other than 0–9 are words to this rule
  ];
  it.each(CASES)('%j with %i → %s', (span, value, agrees) => {
    expect(spanDigitsAgree(span, value)).toBe(agrees);
  });
});
