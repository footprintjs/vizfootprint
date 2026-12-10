/**
 * The condition on a column (the rule behind the screen's `<ColumnFilter>` and
 * an agent's own condition): what each declared type is offered, the emission
 * each comparison is, and the sentences that refuse a value before anything
 * lands.
 */
import { describe, expect, it } from 'vitest';
import { quote } from '../name/quote.js';
import { rangeWords } from './orderedHistory/sentence/commitWords.js';
import { CONDITION_WORDS, conditionColumnName, conditionEmission, conditionsFor, conditionWords, type ConditionColumn, type ConditionOperator } from './columnCondition.js';

const PRICE: ConditionColumn = { field: 'price', type: 'number', label: 'Price', unit: 'USD' };
const DAY: ConditionColumn = { field: 'day', type: 'date' };
const KIND: ConditionColumn = { field: 'kind', type: 'string', label: 'Kind' };
const SOLD: ConditionColumn = { field: 'sold', type: 'boolean' };
const ODD: ConditionColumn = { field: 'constructor', type: 'string' };

describe('what a column is offered', () => {
  it.each([
    ['number', ['at-least', 'at-most', 'more-than', 'less-than', 'between', 'equal', 'not-equal', 'one-of']],
    ['date', ['at-least', 'at-most', 'more-than', 'less-than', 'between', 'equal']],
    ['string', ['equal', 'not-equal', 'one-of']],
    ['boolean', ['equal', 'not-equal']],
    ['unknown', []],
    ['constructor', []],
  ])('a %s column: %j', (type, ops) => {
    expect(conditionsFor(type)).toEqual(ops);
  });

  it('more than and less than are offered under the words the library says them in; a date says after and before', () => {
    expect(Object.values(CONDITION_WORDS)).toEqual(['at least', 'at most', 'more than', 'less than', 'between', 'equal to', 'not equal to', 'one of']);
    expect(conditionsFor('number').map((is) => conditionWords(is, 'number'))).toEqual(['at least', 'at most', 'more than', 'less than', 'between', 'equal to', 'not equal to', 'one of']);
    expect(conditionsFor('date').map((is) => conditionWords(is, 'date'))).toEqual(['at least', 'at most', 'after', 'before', 'between', 'on the UTC day']);
    expect(conditionsFor('string').map((is) => conditionWords(is, 'string'))).toEqual(['equal to', 'not equal to', 'one of']);
  });

  // ONE THING IN THE FORM AND IN THE SENTENCE: the act a strict bound lands is said by the library's
  // range words (the chip, the log, the history reader), and it starts with the word the form offered
  it.each([
    [PRICE, 'more-than', '150', 'more than 150'],
    [PRICE, 'less-than', '150', 'less than 150'],
    [DAY, 'more-than', '2026-01-10', 'after 2026-01-10 00:00 UTC'], // CHANGED ON PURPOSE: said the bare day, which reads as "from the 11th"; it keeps the later times of the 10th
    [DAY, 'less-than', '2026-01-10', 'before 2026-01-10'],
  ] as const)('%o %s %s: the record says "%s", the form offered its first word', (column, is, text, said) => {
    const answer = conditionEmission({ column, is, text });
    const range = (answer as { emission: { rawValue: unknown } }).emission.rawValue;
    expect(rangeWords(range, String)).toBe(said);
    expect(said.startsWith(`${conditionWords(is, column.type)} `)).toBe(true);
  });

  it('a column is named by its declared label and unit, else by its field', () => {
    expect([PRICE, KIND, DAY, ODD].map(conditionColumnName)).toEqual(['Price (USD)', 'Kind', 'day', 'constructor']);
  });
});

describe('the emission each comparison is', () => {
  const emit = (column: ConditionColumn, is: ConditionOperator, text: string, to?: string) => conditionEmission({ column, is, text, ...(to === undefined ? {} : { to }) });
  it.each([
    [PRICE, 'at-least', '150', undefined, { rawValue: [150, null], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'at-most', ' 1e2 ', undefined, { rawValue: [null, 100], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'between', '-5', '5', { rawValue: [-5, 5], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'between', '5', '5', { rawValue: [5, 5], encoding: { kind: 'interval', field: 'price' } }],
    [DAY, 'between', '2026-01-01', '2026-02-28', { rawValue: ['2026-01-01', '2026-02-28'], encoding: { kind: 'interval', field: 'day' } }],
    [DAY, 'at-least', ' 2024-02-29 ', undefined, { rawValue: ['2024-02-29', null], encoding: { kind: 'interval', field: 'day' } }],
    // a strict bound is recorded as itself: the end that leaves its value out
    [PRICE, 'more-than', '150', undefined, { rawValue: [{ exclusive: 150 }, null], encoding: { kind: 'interval', field: 'price' } }],
    [PRICE, 'less-than', ' -0.5 ', undefined, { rawValue: [null, { exclusive: -0.5 }], encoding: { kind: 'interval', field: 'price' } }],
    [DAY, 'more-than', '2026-01-10', undefined, { rawValue: [{ exclusive: '2026-01-10' }, null], encoding: { kind: 'interval', field: 'day' } }],
    [DAY, 'less-than', '2026-02-01', undefined, { rawValue: [null, { exclusive: '2026-02-01' }], encoding: { kind: 'interval', field: 'day' } }],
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

describe('between keeps both ends unless it is asked to leave one out', () => {
  const between = (column: ConditionColumn, text: string, to: string, ends: { leavesOutLow?: boolean; leavesOutHigh?: boolean } = {}) => conditionEmission({ column, is: 'between', text, to, ...ends });
  it.each([
    [PRICE, '20', '30', { leavesOutHigh: true }, [20, { exclusive: 30 }]],
    [PRICE, '20', '30', { leavesOutLow: true }, [{ exclusive: 20 }, 30]],
    [PRICE, '20', '30', { leavesOutLow: true, leavesOutHigh: true }, [{ exclusive: 20 }, { exclusive: 30 }]],
    [DAY, '2026-01-01', '2026-02-01', { leavesOutHigh: true }, ['2026-01-01', { exclusive: '2026-02-01' }]],
    [PRICE, '20', '30', { leavesOutLow: false, leavesOutHigh: false }, [20, 30]],
  ] as const)('%o %s – %s %j lands %j', (column, text, to, ends, range) => {
    expect(between(column, text, to, ends)).toEqual({ ok: true, emission: { rawValue: range, encoding: { kind: 'interval', field: column.field } } });
  });

  it('with both ends kept (the default) the emission is byte for byte the closed pair it always was', () => {
    for (const ends of [{}, { leavesOutLow: false }, { leavesOutLow: false, leavesOutHigh: false }]) {
      expect(JSON.stringify(between(PRICE, '5', '5', ends))).toBe('{"ok":true,"emission":{"rawValue":[5,5],"encoding":{"kind":"interval","field":"price"}}}');
      expect(JSON.stringify(between(DAY, '2026-01-01', '2026-02-28', ends))).toBe('{"ok":true,"emission":{"rawValue":["2026-01-01","2026-02-28"],"encoding":{"kind":"interval","field":"day"}}}');
    }
  });

  it('the two flags belong to between: another comparison lands what it always did', () => {
    const ends = { leavesOutLow: true, leavesOutHigh: true };
    expect(conditionEmission({ column: PRICE, is: 'at-least', text: '5', ...ends })).toEqual(conditionEmission({ column: PRICE, is: 'at-least', text: '5' }));
    expect(conditionEmission({ column: PRICE, is: 'less-than', text: '5', ...ends })).toEqual({ ok: true, emission: { rawValue: [null, { exclusive: 5 }], encoding: { kind: 'interval', field: 'price' } } });
  });

  it.each([
    [PRICE, '5', '5', { leavesOutHigh: true }, 'the low end 5 is not below the high end 5: a range that leaves out an end must have room between its ends'],
    [PRICE, '5', '5', { leavesOutLow: true }, 'the low end 5 is not below the high end 5: a range that leaves out an end must have room between its ends'],
    // reversed ends are an ORDER fault, whatever is left out: the order sentence comes first, the room one only for equal ends
    [PRICE, '9', '1', { leavesOutLow: true, leavesOutHigh: true }, 'the low end 9 is above the high end 1: between takes its ends low first'],
    [PRICE, '6', '5', { leavesOutLow: true }, 'the low end 6 is above the high end 5: between takes its ends low first'],
    [DAY, '2026-02-01', '2026-01-01', { leavesOutHigh: true }, 'the low end 2026-02-01 is above the high end 2026-01-01: between takes its ends low first'],
    [DAY, '2026-01-05', '2026-01-05', { leavesOutHigh: true }, 'the low end 2026-01-05 is not below the high end 2026-01-05: a range that leaves out an end must have room between its ends'],
    // both ends kept: today's rule and today's sentence
    [PRICE, '9', '1', {}, 'the low end 9 is above the high end 1: between keeps both ends, low first'],
  ] as const)('%o %s – %s %j is refused: %s', (column, text, to, ends, sentence) => {
    expect(between(column, text, to, ends)).toEqual({ ok: false, sentence });
  });
});

describe('refused before anything lands, in a sentence', () => {
  it.each([
    [KIND, 'at-least', 'a', undefined, 'Kind is not offered “at least”: its type is string'],
    [KIND, 'more-than', 'a', undefined, 'Kind is not offered “more than”: its type is string'],
    [SOLD, 'less-than', 'true', undefined, 'sold is not offered “less than”: its type is boolean'],
    [PRICE, 'more-than', 'lots', undefined, '"lots" is not a number, so it cannot bound Price (USD)'],
    [DAY, 'less-than', '2026-02-30', undefined, '"2026-02-30" is not a day written YYYY-MM-DD that exists, so it cannot bound day'],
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

describe('the session door', () => {
  it('hands a host the words a comparison is offered under, by column type', async () => {
    // a host that draws its own menu says a date's strict bounds as the form and the chip do; it must not write them again
    const door = await import('./index.js');
    expect(door.conditionWords).toBe(conditionWords);
    expect(door.CONDITION_WORDS).toBe(CONDITION_WORDS);
    expect([door.conditionEmission, door.conditionsFor, door.conditionColumnName]).toEqual([conditionEmission, conditionsFor, conditionColumnName]);
    expect([door.conditionWords('more-than', 'date'), door.conditionWords('less-than', 'date')]).toEqual(['after', 'before']);
    expect([door.conditionWords('more-than', 'number'), door.conditionWords('less-than', 'number')]).toEqual(['more than', 'less than']);
  });
});
