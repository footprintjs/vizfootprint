/**
 * The rules behind `<ColumnFilter>`: what each declared type is offered, the
 * emission each comparison is, and the sentences that refuse a value before
 * anything lands.
 */
import { describe, expect, it } from 'vitest';
import { quote } from 'vizfootprint/def';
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
    [DAY, 'between', '2026-01-01', '2026-02-28', { rawValue: ['2026-01-01', '2026-02-28'], encoding: { kind: 'interval', field: 'day' } }],
    [DAY, 'at-least', ' 2024-02-29 ', undefined, { rawValue: ['2024-02-29', null], encoding: { kind: 'interval', field: 'day' } }],
    // a text value is exactly what was typed, its spaces included; a number is read after trimming
    [KIND, 'equal', '  North  ', undefined, { rawValue: '  North  ', encoding: { kind: 'point', field: 'kind' } }],
    [KIND, 'not-equal', ' Formal', undefined, { rawValue: { values: [' Formal'], exclude: true }, encoding: { kind: 'match', field: 'kind' } }],
    [KIND, 'equal', '   ', undefined, { rawValue: '   ', encoding: { kind: 'point', field: 'kind' } }],
    [PRICE, 'at-least', ' 5 ', undefined, { rawValue: [5, null], encoding: { kind: 'interval', field: 'price' } }],
    [DAY, 'at-most', ' 2026-01-05 ', undefined, { rawValue: [null, '2026-01-05'], encoding: { kind: 'interval', field: 'day' } }],
    [SOLD, 'equal', ' false ', undefined, { rawValue: false, encoding: { kind: 'point', field: 'sold' } }],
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
    [DAY, 'at-least', '01/10/2026', undefined, '"01/10/2026" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    [DAY, 'at-most', '2026-13-45', undefined, '"2026-13-45" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    // a day the calendar does not have, though every part is in range
    [DAY, 'at-most', '2026-02-30', undefined, '"2026-02-30" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    [DAY, 'at-least', '2025-02-29', undefined, '"2025-02-29" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    // a time or an offset after the day: the bound is a day, nothing else
    [DAY, 'at-most', '2026-01-05T10:00Z', undefined, '"2026-01-05T10:00Z" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    [DAY, 'between', '2026-01-01', '2026-02-01T12:00', '"2026-02-01T12:00" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    [DAY, 'at-least', '2026-1-5', undefined, '"2026-1-5" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    // exactly true or false: anything else is refused, never read as false (or as true)
    [SOLD, 'equal', 'yes', undefined, '"yes" is neither true nor false, the two values sold holds'],
    [SOLD, 'not-equal', 'TRUE', undefined, '"TRUE" is neither true nor false, the two values sold holds'],
    [KIND, 'one-of', 'a,,b', undefined, 'type a value for Kind (one of takes values separated by commas)'],
    [PRICE, 'at-least', 'cheap', undefined, '"cheap" is not a number, so it cannot bound Price (USD)'],
    [PRICE, 'between', '1', 'lots', '"lots" is not a number, so it cannot bound Price (USD)'],
    [PRICE, 'at-most', '1e400', undefined, '"1e400" is not a number, so it cannot bound Price (USD)'],
  ] as const)('%o %s %s', (column, is, text, to, sentence) => {
    expect(conditionEmission({ column, is, text, ...(to === undefined ? {} : { to }) })).toEqual({ ok: false, sentence });
  });
});

describe('typed text a refusal repeats is quoted, escaped and cut by the library', () => {
  // 300 characters: markup, a right-to-left override and a zero-width space inside the first 40
  const typed = `<b>x</b>\u202Eevil\u200Bend${'z'.repeat(300 - 17)}`;
  it.each([
    [PRICE, 'at-least', 'is not a number, so it cannot bound Price (USD)'],
    [DAY, 'at-most', 'is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
    [SOLD, 'equal', 'is neither true nor false, the two values sold holds'],
  ] as const)('a %o column: the sentence quotes it through quote()', (column, is, rest) => {
    expect(typed).toHaveLength(300);
    const answer = conditionEmission({ column, is, text: typed });
    expect(answer).toEqual({ ok: false, sentence: `${quote(typed)} ${rest}` });
    const sentence = (answer as { sentence: string }).sentence;
    // quoted and cut: the first 40 units, then how long it was
    expect(sentence.startsWith('"<b>x</b>\\u202eevil\\u200bend')).toBe(true);
    expect(sentence).toContain('… (300 characters)');
    // escaped: neither invisible character is in the sentence raw
    expect(sentence).not.toMatch(/[\u202E\u200B]/u);
    expect(sentence.length).toBeLessThan(150);
  });
});
