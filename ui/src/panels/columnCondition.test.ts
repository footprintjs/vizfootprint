/**
 * The rules behind `<ColumnFilter>`: what each declared type is offered, the
 * emission each comparison is, and the sentences that refuse a value before
 * anything lands.
 */
import { describe, expect, it } from 'vitest';
import type { ColumnView } from '../adapter/types.js';
import { CONDITION_WORDS, conditionColumnName, conditionEmission, conditionsFor, type ConditionOperator } from './columnCondition.js';

const PRICE: ColumnView = { field: 'price', type: 'number', label: 'Price', unit: 'USD' };
const DAY: ColumnView = { field: 'day', type: 'date' };
const KIND: ColumnView = { field: 'kind', type: 'string', label: 'Kind' };
const SOLD: ColumnView = { field: 'sold', type: 'boolean' };
const ODD: ColumnView = { field: 'constructor', type: 'string' };

describe('what a column is offered', () => {
  it.each([
    ['number', ['at-least', 'at-most', 'between']],
    ['date', ['at-least', 'at-most', 'between']],
    ['string', ['equal', 'not-equal', 'one-of']],
    ['boolean', ['equal', 'not-equal']],
    ['unknown', []],
    ['constructor', []],
  ])('a %s column: %j', (type, ops) => {
    expect(conditionsFor(type)).toEqual(ops);
  });

  it('more than and less than are offered to no type', () => {
    expect(Object.values(CONDITION_WORDS)).toEqual(['at least', 'at most', 'between', 'equal to', 'not equal to', 'one of']);
  });

  it('a column is named by its declared label and unit, else by its field', () => {
    expect([PRICE, KIND, DAY, ODD].map(conditionColumnName)).toEqual(['Price (USD)', 'Kind', 'day', 'constructor']);
  });
});

describe('the emission each comparison is', () => {
  const emit = (column: ColumnView, is: ConditionOperator, text: string, to?: string) => conditionEmission({ column, is, text, ...(to === undefined ? {} : { to }) });
  it.each([
    [PRICE, 'at-least', '150', undefined, { rawValue: [150, null], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'at-most', ' 1e2 ', undefined, { rawValue: [null, 100], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'between', '-5', '5', { rawValue: [-5, 5], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'between', '5', '5', { rawValue: [5, 5], encoding: { kind: 'interval', field: 'price' } }],
    [DAY, 'between', '2026-01-01', '2026-02-01T12:00', { rawValue: ['2026-01-01', '2026-02-01T12:00'], encoding: { kind: 'interval', field: 'day' } }],
    [KIND, 'equal', ' Formal ', undefined, { rawValue: 'Formal', encoding: { kind: 'point', field: 'kind' } }],
    [KIND, 'not-equal', '7', undefined, { rawValue: { values: ['7'], exclude: true }, encoding: { kind: 'match', field: 'kind' } }],
    [KIND, 'one-of', 'a, b ,c', undefined, { rawValue: { values: ['a', 'b', 'c'] }, encoding: { kind: 'match', field: 'kind' } }],
    [SOLD, 'equal', 'true', undefined, { rawValue: true, encoding: { kind: 'point', field: 'sold' } }],
    [SOLD, 'not-equal', 'false', undefined, { rawValue: { values: [false], exclude: true }, encoding: { kind: 'match', field: 'sold' } }],
    [ODD, 'equal', 'x', undefined, { rawValue: 'x', encoding: { kind: 'point', field: 'constructor' } }],
  ] as const)('%o %s %s', (column, is, text, to, emission) => {
    expect(emit(column, is, text, to)).toEqual({ ok: true, emission });
  });
});

describe('refused before anything lands, in a sentence', () => {
  it.each([
    [KIND, 'at-least', 'a', undefined, 'Kind is not offered “at least”: its type is string'],
    [{ field: 'raw', type: 'unknown' }, 'equal', 'a', undefined, 'raw is not offered “equal to”: its type is unknown'],
    [PRICE, 'at-least', '  ', undefined, 'type a value for Price (USD)'],
    [PRICE, 'between', '1', undefined, 'type a value for Price (USD)'],
    [PRICE, 'between', '9', '1', 'the low end 9 is above the high end 1: between keeps both ends, low first'],
    [DAY, 'between', '2026-02-01', '2026-01-01', 'the low end 2026-02-01 is above the high end 2026-01-01: between keeps both ends, low first'],
    [DAY, 'at-least', '01/10/2026', undefined, '“01/10/2026” is not a date written as YYYY-MM-DD, so it cannot bound day'],
    [DAY, 'at-most', '2026-13-45', undefined, '“2026-13-45” is not a date written as YYYY-MM-DD, so it cannot bound day'],
    [KIND, 'one-of', 'a,,b', undefined, 'type a value for Kind (one of takes values separated by commas)'],
    [
      PRICE,
      'at-least',
      'cheap',
      undefined,
      'the condition on Price (USD) delivered the interval ["cheap",null] on "price", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    ],
    [
      PRICE,
      'between',
      '1',
      'lots',
      'the condition on Price (USD) delivered the interval [1,"lots"] on "price", whose scale is quantitative — numeric bounds address that axis, so no row can answer the clause; an interval addresses the axis it was drawn on',
    ],
  ] as const)('%o %s %s', (column, is, text, to, sentence) => {
    expect(conditionEmission({ column, is, text, ...(to === undefined ? {} : { to }) })).toEqual({ ok: false, sentence });
  });
});
