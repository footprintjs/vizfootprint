/**
 * A number and its unit as a person reads them.
 *
 * | given | written |
 * |---|---|
 * | thousands | grouped by commas, the same on every machine |
 * | no plain decimal (`1e+21`, `NaN`) | as it is |
 * | a unit that starts with a sign (`%`, `‰`, `°C`) | against its number |
 * | any other unit | after a space |
 * | a unit of only invisible characters | as if there were none |
 * | a unit with a right-to-left letter or a direction control | isolated (U+2068 … U+2069) |
 */
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { amountText, numberText, unitSign, withUnit } from './index.js';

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
  [5255, 'flights', '5,255 flights'], [72, 'kg', '72 kg'], [4, '', '4'], [4, undefined, '4'], [4, ' \u200B', '4'],
])('%s in %s is written %s', (value, unit, text) => {
  expect(amountText(value, unit)).toBe(text);
});

it('joins a unit to words already written', () => {
  expect(withUnit('1 of 3', 'flights')).toBe('1 of 3 flights');
  expect(withUnit('1 of 3', '%')).toBe('1 of 3%');
});

it('a unit with a direction of its own turns nothing round', () => {
  expect(amountText(3775, 'رحلة')).toBe('3,775 \u2068رحلة\u2069');
  expect(amountText(5, '\u202Ekg')).toBe('5 \u2068\u202Ekg\u2069');
});

it.each([
  ['%', '%'], ['‰', '‰'], ['°C', '°C'], ['% of flights', '%'], ['°C in the shade', '°C'],
  ['flights', ''], ['per cent %', ''], ['', ''], [undefined, ''],
])('the sign of %s is "%s": all a bare value beside a mark has room for', (unit, sign) => {
  expect(unitSign(unit)).toBe(sign);
});

it.each(['ui/src', 'studio/src'])('no file of %s groups a number by a rule of its own, or by the machine’s locale', (folder) => {
  const src = fileURLToPath(new URL(`../../${folder}`, import.meta.url));
  const files = readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((name) => /\.tsx?$/.test(name) && !/\.test\./.test(name));
  expect(files.length).toBeGreaterThan(30);
  expect(files.filter((name) => /\.toLocaleString\(|Intl\.NumberFormat/.test(readFileSync(path.join(src, name), 'utf8')))).toEqual([]);
});
