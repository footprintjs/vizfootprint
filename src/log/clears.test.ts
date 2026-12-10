/**
 * `CommitRecord.clears` — the judge and the copy of what one commit cleared.
 *
 * | given                                         | what holds                                             |
 * |-----------------------------------------------|--------------------------------------------------------|
 * | a well-formed list (a point, a pair kind)     | no problem; the copy is fresh, frozen, named keys only |
 * | not a list, or an empty one                   | one problem: a non-empty list                          |
 * | an entry that is not an object                | that entry must be an object                           |
 * | an unknown key, no view, a view named twice   | each named, in reading order                           |
 * | a kind outside the five, a field not a text   | each named                                             |
 * | `fields` not two texts, a pair kind without   | each named                                             |
 */
import { describe, expect, it } from 'vitest';
import { clearsProblems, copyClears, type ClearedSelection } from './clears.js';

const point = { viewId: 'bar', kind: 'point', field: 'region' } as const;
const cell = { viewId: 'heat', kind: 'cell', field: 'price × region', fields: ['price', 'region'] } as const;

describe('clearsProblems', () => {
  it('a well-formed list has none', () => {
    expect(clearsProblems([point, cell, { viewId: 'net', kind: 'neighbourhood', field: 'source → target', fields: ['source', 'target'] }])).toEqual([]);
  });

  it.each([[undefined], [null], ['all'], [[]], [{ 0: point, length: 1 }]])('%j is not a non-empty list', (raw) => {
    expect(clearsProblems(raw)).toEqual(['clears, if present, must be a non-empty list of the selections the commit cleared']);
  });

  it('names every problem of every entry, in reading order', () => {
    expect(clearsProblems([null, ['bar'], 7, { ...point, note: 1 }, { kind: 'point', field: 'x' }, { ...point, viewId: '' }, point, { ...point, kind: 'box', field: 3 }])).toEqual([
      'clears[0] must be an object',
      'clears[1] must be an object',
      'clears[2] must be an object',
      'clears[3] has an unknown key "note"',
      'clears[4].viewId must be a non-empty string',
      'clears[5].viewId must be a non-empty string',
      // the entry with an unknown key already named "bar"
      'clears[6].viewId "bar" is named twice — a view holds one selection',
      'clears[7].viewId "bar" is named twice — a view holds one selection',
      'clears[7].kind must be one of point|interval|cell|match|neighbourhood',
      'clears[7].field must be a string',
    ]);
  });

  it('a pair kind names its two columns; `fields` is exactly two texts', () => {
    expect(clearsProblems([{ viewId: 'heat', kind: 'cell', field: 'p × r' }, { ...cell, viewId: 'h2', fields: ['price'] }, { ...cell, viewId: 'h3', fields: ['a', 2] }, { ...point, fields: 'ab' }])).toEqual([
      'clears[0] is a cell, and needs `fields` — the two columns it names together',
      'clears[1].fields, if present, must be exactly two column names',
      'clears[2].fields, if present, must be exactly two column names',
      'clears[3].fields, if present, must be exactly two column names',
    ]);
  });
});

describe('copyClears', () => {
  it('is a fresh, deeply frozen copy holding only the named keys', () => {
    const given = [{ ...point, extra: 'x' } as unknown as ClearedSelection, { ...cell, fields: ['price', 'region'] as [string, string] }];
    const copy = copyClears(given);
    expect(copy).toEqual([point, cell]);
    expect(copy[1]!.fields).not.toBe(given[1]!.fields);
    expect(Object.isFrozen(copy) && Object.isFrozen(copy[0]) && Object.isFrozen(copy[1]!.fields)).toBe(true);
  });
});
