import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { repeatNote } from '../charts/groups/groups.js';
import { undrawnWords } from '../contract/marks/words.js';
import { filteredWords, partlyWords, pointedWords } from '../linkedPhrases/phraseRows.js';
import { amountText, meanText, measureText, numberText, unitSign, withUnit } from './amount.js';
import { excludedNote, noValueNote, outsideNotes, undatedNote } from './scales.js';

it.each([
  [0, '0'], [-0, '0'], [7, '7'], [999, '999'], [1000, '1,000'], [3775, '3,775'], [-1200, '-1,200'], [1234567, '1,234,567'],
  [13.3, '13.3'], [1234.5678, '1,234.5678'], [0.1 + 0.2, '0.30000000000000004'], [0.0000012345678901234567, '0.0000012345678901234567'],
  [1e21, '1e+21'], [1.5e300, '1.5e+300'], [5e-9, '5e-9'], [Number.NaN, 'NaN'], [Number.POSITIVE_INFINITY, 'Infinity'],
])('%s is written %s', (value, text) => {
  expect(numberText(value)).toBe(text);
});

it('drops and adds no digit: without the commas it is the number', () => {
  for (let i = 0; i < 2000; i += 1) {
    const value = (i % 2 === 0 ? 1 : -1) * (i * 7919.037) ** (i % 5);
    expect(numberText(value).replaceAll(',', '')).toBe(String(value));
  }
});

it.each([
  [13.3, '%', '13.3%'], [2, '‰', '2‰'], [20, '°C', '20°C'], [13.3, '% of flights', '13.3% of flights'],
  [5255, 'flights', '5,255 flights'], [72, 'kg', '72 kg'], [4, '', '4'], [4, undefined, '4'],
])('%s in %s is written %s', (value, unit, text) => {
  expect(amountText(value, unit)).toBe(text);
});

it('joins a unit to words already written', () => {
  expect(withUnit('1 of 3', 'flights')).toBe('1 of 3 flights');
  expect(withUnit('1 of 3', '%')).toBe('1 of 3%');
});

it.each([
  ['%', '%'], ['‰', '‰'], ['°C', '°C'], ['% of flights', '%'], ['°C in the shade', '°C'],
  ['flights', ''], ['per cent %', ''], ['', ''], [undefined, ''],
])('the sign of %s is "%s": all a bare value beside a mark has room for', (unit, sign) => {
  expect(unitSign(unit)).toBe(sign);
});

it('writes what a mark measures the way its chart does', () => {
  expect(measureText({ measure: 3775 }, 'flights')).toBe('3,775 flights');
  expect(measureText({ measure: 2008, plain: true })).toBe('2008');
  expect(measureText({ measure: 2008, plain: true }, 'kg')).toBe('2008 kg');
  expect(measureText({ measure: 13.3, plain: true }, '%')).toBe('13.3%');
});

it.each([
  [11326 / 3, '3,775.33'], [1e4 / 3, '3,333.33'], [4, '4'], [2.006, '2.01'], [-1234.567, '-1,234.57'],
  [1 / 3, '0.333'], [0.0001234567, '0.000123'], [-2 / 3, '-0.667'], [0.99999, '1'], [0, '0'],
])('a mean of %s is written %s, in a tooltip and beside the arrow alike', (mean, text) => {
  expect(meanText(mean)).toBe(text);
  expect(measureText({ measure: mean, mean: true })).toBe(text);
  expect(measureText({ measure: mean, mean: true }, 'ms')).toBe(`${text} ms`);
});

it('a mean that is also a place on an axis is rounded and keeps its plain digits', () => {
  expect(measureText({ measure: 6025 / 3, plain: true, mean: true })).toBe('2008.33');
  expect(measureText({ measure: 6025 / 3, plain: true })).toBe(String(6025 / 3));
  expect(measureText({ measure: 11326 / 3, mean: false })).toBe('3,775.3333333333335');
});

it.each([
  ['on a logarithmic axis', excludedNote(1200), '1,200 values are not drawn'],
  ['on a date axis', undatedNote(1200), '1,200 values are not drawn'],
  ['with no x', noValueNote(1200), '1,200 points are not drawn'],
  ['past an axis’s span', outsideNotes([{ channel: 'x', given: [0, 1], values: Array.from({ length: 1200 }, () => 2) }]).join(), 'x has 1,200 values outside'],
  ['of repeated marks', repeatNote(Array.from({ length: 1200 }, (_unused, i) => `East ${i}`), ['bar', 'bars'], 'category') ?? '', '1,200 bars repeat a category already drawn and are not drawn (the first is): East 0, East 1, East 2, East 3, East 4 and 1,195 more'],
  ['of rows', undrawnWords({ filtered: 0, noValue: 1200, notANumber: 34, outside: 0 }) ?? '', '1,234 rows draw nothing: 1,200 have no value to draw, 34 hold'],
])('the count of what a chart leaves out, %s, is written the same way', (_, said, count) => {
  expect(said).toContain(count);
});

it('the rows a phrase stands for are counted the same way', () => {
  expect([filteredWords(1200, 0), filteredWords(3775, 1200)]).toEqual(['all 1,200 rows are filtered out', '2,575 of 3,775 rows are filtered out']);
  expect([partlyWords(1200, 1200), partlyWords(1200, 3775)]).toEqual(['all 1,200 rows are only partly in it', '1,200 of 3,775 rows are only partly in it']);
  expect(pointedWords({ ids: [], hovered: 1200, rows: 3775, partly: 1100, listed: true })).toBe('1,200 of 3,775 rows of this phrase are pointed at, 1,100 of them only in part');
  expect(pointedWords({ ids: [], hovered: 1200, rows: 1200, listed: true })).toBe('all 1,200 rows of this phrase are pointed at');
});

it('no file of the package groups a number by a rule of its own, or by the machine’s locale', () => {
  const src = fileURLToPath(new URL('..', import.meta.url));
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name));
  expect(files.length).toBeGreaterThan(100);
  expect(files.filter((name) => /\.toLocaleString\(|Intl\.NumberFormat/.test(readFileSync(path.join(src, name), 'utf8')))).toEqual([]);
});
