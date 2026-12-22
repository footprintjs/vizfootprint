/**
 * AN ADDED COLUMN, IN PLAIN WORDS — the act that lands a computed column says
 * the column's name and what the record holds about how it was made, and no
 * more: a formula's text, the columns a declared tree reads, a receipt's named
 * values. A record that holds less says less; a record that holds no
 * declaration at all reads as it always did ("analysis rate").
 */
import { describe, expect, it } from 'vitest';
import { actSentence, actWords, type ActToSay } from './actSentence.js';
import { commitWords } from './commitWords.js';

const analysis = (id: string, def?: unknown, extra: Partial<ActToSay> = {}): ActToSay =>
  ({ kind: 'analyze', by: 'agent', computedBy: 'system', viewId: `analysis:${id}`, field: '__analysis__', value: { id, table: 'data', ...(def === undefined ? {} : { def }) }, ...extra });
const tree = { ops: 1, kind: 'row', expr: { op: 'div', args: [{ col: 'cases' }, { op: 'add', args: [{ col: 'population' }, { col: 'cases' }] }] } };

describe('the act that lands a computed column', () => {
  it('a declared tree: its name and the columns it reads, in the order it reads them', () => {
    expect(actSentence(analysis('derive:data:rate', { builtin: 'derive', name: 'rate', column: tree }))).toBe('agent (computed by system): added column rate from cases, population');
    expect(actWords(analysis('derive:data:one', { builtin: 'derive', name: 'one', column: { ops: 1, kind: 'row', expr: { lit: 1 } } }))).toBe('added column one');
  });

  it('a formula: its name and its text', () => {
    expect(actWords(analysis('formula:per1000', { builtin: 'formula', name: 'per1000', expression: 'cases / population * 1000' }))).toBe('added column per1000 = cases / population * 1000');
  });

  it('values a host computed: its name, and its receipt as the record holds it', () => {
    const receipt = { formula: 'zscore', parameters: { window: 7, centred: true, note: null }, inputs: ['sha256:ab', 'sha256:cd'] };
    expect(actWords(analysis('keyed:data:score', { builtin: 'keyedColumn', name: 'score', table: 'data', values: [['a', 1]], receipt })))
      .toBe('added column score (its receipt: formula = zscore, parameters = {window = 7, centred = true, note = ∅}, inputs = [sha256:ab, sha256:cd])');
    expect(actWords(analysis('keyed:data:bare', { builtin: 'keyedColumn', name: 'bare', table: 'data', values: [] }))).toBe('added column bare');
    expect(actWords(analysis('derive:data:r', { builtin: 'derive', name: 'r', column: tree, receipt: { by: 'desk' } }))).toBe('added column r from cases, population (its receipt: by = desk)');
  });

  it('a long receipt is cut by the list rule at every level, and a deep one says how much it holds', () => {
    const receipt = { a: 1, b: 2, c: 3, d: 4, e: 5, f: 6, g: 7, deep: { one: { two: { three: 3 } } }, many: [1, 2, 3, 4, 5, 6] };
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt }), { listed: 9 }))
      .toBe('added column k (its receipt: a = 1, b = 2, c = 3, d = 4, e = 5, f = 6, g = 7, deep = {one = {two = a record of 1 name}}, many = [1, 2, 3, 4, 5, 6])');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt })))
      .toBe('added column k (its receipt: a = 1, b = 2, c = 3, d = 4, e = 5, and 4 more)');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt: { list: [[1, 2], [[3]]] } })))
      .toBe('added column k (its receipt: list = [[1, 2], [a list of 1 value]])');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt: { at: [[[1, 2], { a: 1, b: 2 }]] } })))
      .toBe('added column k (its receipt: at = [[a list of 2 values, a record of 2 names]])');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt: { empty: {}, none: [] } })))
      .toBe('added column k (its receipt: empty = {}, none = [])');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt: {} }))).toBe('added column k (its receipt is empty)');
  });

  it('an empty name, formula or receipt name reads as the empty text, ""', () => {
    expect(actWords(analysis('formula:e', { builtin: 'formula', name: '', expression: 'a' }))).toBe('added column "" = a');
    expect(actWords(analysis('keyed:data:e', { builtin: 'keyedColumn', name: 'e', table: 'data', values: [], receipt: { '': '' } }))).toBe('added column e (its receipt: "" = "")');
    expect(actWords(analysis('derive:data:e', { builtin: 'derive', name: 'e', column: { ops: 1, kind: 'row', expr: { col: '' } } }))).toBe('added column e from ""');
  });

  it('text from outside is escaped and cut, as every other name in a sentence', () => {
    expect(actWords(analysis('formula:q', { builtin: 'formula', name: 'a"b', expression: 'x\ny' }))).toBe('added column a\\"b = x\\ny');
    expect(actWords(analysis('keyed:data:k', { builtin: 'keyedColumn', name: 'k', table: 'data', values: [], receipt: { ['n'.repeat(70)]: 'v' } })))
      .toBe(`added column k (its receipt: ${'n'.repeat(60)} (the first 60 of 70 characters) = v)`);
  });

  it('says what the record holds and no more', () => {
    // no declaration on the record (a module or a raw def): which analysis, as before
    expect(actWords(analysis('rate'))).toBe('analysis rate');
    // a declaration that lands no single named column
    expect(actWords(analysis('groupby', { builtin: 'groupBy', by: 'region', measure: 'cases', name: 'counts' }))).toBe('analysis groupby');
    // a name that is not text, or a declaration that is not a record
    expect(actWords(analysis('derive:data:x', { builtin: 'derive', name: 7, column: tree }))).toBe('analysis derive:data:x');
    expect(actWords(analysis('derive:data:x', 'derive'))).toBe('analysis derive:data:x');
    // a tree that is not one, a formula with no text, a receipt that is not a record
    expect(actWords(analysis('derive:data:x', { builtin: 'derive', name: 'x', column: 5 }))).toBe('added column x');
    expect(actWords(analysis('formula:x', { builtin: 'formula', name: 'x' }))).toBe('added column x');
    expect(actWords(analysis('keyed:data:x', { builtin: 'keyedColumn', name: 'x', receipt: 'by hand' }))).toBe('added column x (its receipt: a value these words cannot say)');
    expect(actWords(analysis('keyed:data:x', { builtin: 'keyedColumn', name: 'x', receipt: { v: Number.NaN, f: {} } }))).toBe('added column x (its receipt: v = a value these words cannot say, f = {})');
    // the value the reader left out: named, as before
    expect(actWords(analysis('rate', undefined, { value: undefined, omitted: { value: 'unsupported-value' } })))
      .toBe('analysis rate (its value is not shown: a kind of value this reader does not carry)');
  });

  it('the chip says the same words; the test lane is not a column', () => {
    const value = { id: 'derive:data:rate', table: 'data', def: { builtin: 'derive', name: 'rate', column: tree } };
    expect(commitWords({ viewId: 'analysis:derive:data:rate', kind: 'point', field: '__analysis__', value })).toBe('added column rate from cases, population');
    expect(commitWords({ viewId: 'analysis:lift', kind: 'point', field: 'pValue', value: { ...value, p: 0.1 } })).toBe('test lift');
  });
});

describe('an analysis is said by the names its declaration lands, as the names ledger reads them', () => {
  it('a rollup: its measures, and nothing where a log holds no list of them', () => {
    expect(actWords(analysis('r', { builtin: 'rollup', table: 'books', from: 'loans', measures: [{ as: 'loans' }, { as: 'days' }] }))).toBe('added columns loans, days');
    for (const measures of [undefined, 'loans', [null], [{ as: 7 }], []]) expect(actWords(analysis('r', { builtin: 'rollup', measures }))).toBe('analysis r');
  });

  it('a clustering, a layout and an aggregate: the column, the columns and the table', () => {
    expect(actWords(analysis('kmeans', { builtin: 'clustering', columns: ['x', 'y'], k: 3, outColumn: 'cluster' }))).toBe('added column cluster');
    expect(actWords(analysis('layout:force', { builtin: 'layout', xColumn: 'px', yColumn: 'py' }))).toBe('added columns px, py');
    // a name the record gives twice is one name it lands, said once
    expect(actWords(analysis('layout:same', { builtin: 'layout', xColumn: 'p', yColumn: 'p' }))).toBe('added column p');
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: 'counts', by: ['region'], measures: [] }))).toBe('added table counts');
    expect(commitWords({ viewId: 'analysis:agg', kind: 'point', field: '__analysis__', value: { id: 'agg', table: 'data', def: { builtin: 'aggregate', name: 'counts' } } }))
      .toBe('added table counts');
  });

  it('the name is the record\'s text, escaped and cut, and a right-to-left one is closed', () => {
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: 'a"b' }))).toBe('added table a\\"b');
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: 't'.repeat(70) }))).toBe(`added table ${'t'.repeat(60)} (the first 60 of 70 characters)`);
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: 'סיכום' }))).toBe('added table ⁨סיכום⁩');
  });

  it('falls back to the analysis id only when the record names nothing it lands', () => {
    // a clustering or a layout that names no column it writes; a group-by, whose table name the ledger does not hold
    expect(actWords(analysis('kmeans', { builtin: 'clustering', columns: ['x'], k: 2 }))).toBe('analysis kmeans');
    expect(actWords(analysis('layout:force', { builtin: 'layout' }))).toBe('analysis layout:force');
    expect(actWords(analysis('groupby', { builtin: 'groupBy', by: 'region', measure: 'cases' }))).toBe('analysis groupby');
    // a name that is not text or is empty, a builtin that is not text, and a builtin this version does not know
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: 7 }))).toBe('analysis agg');
    expect(actWords(analysis('agg', { builtin: 'aggregate', name: '' }))).toBe('analysis agg');
    expect(actWords(analysis('layout:x', { builtin: 'layout', xColumn: 'px', yColumn: 3 }))).toBe('added column px');
    expect(actWords(analysis('x', { builtin: 5, name: 'n' }))).toBe('analysis x');
    expect(actWords(analysis('x', { builtin: 'teleport', name: 'n' }))).toBe('analysis x');
  });
});
