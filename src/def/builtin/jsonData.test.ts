import { describe, expect, it, vi } from 'vitest';
import { isJsonData } from './jsonData.js';

const round: Record<string, unknown> = {};
round['self'] = { round };
const nested = (levels: number): unknown => Array.from({ length: levels }).reduce((inner: unknown) => [inner], 0);
const holed = [1, 2, 3];
delete holed[1];

describe('data that a log carries', () => {
  it.each([['text', ''], ['a number', -1.5], ['true or false', false], ['nothing', null], ['a list', [1, ['a']]], ['a record', { a: { b: [null] } }], ['a record of names that every object has', JSON.parse('{"__proto__": 1, "constructor": 2}')], ['one with no prototype', Object.assign(Object.create(null) as object, { a: 1 })], ['a value that stands at two places', { a: holed.slice(0, 1), b: holed.slice(0, 1) }], ['64 levels', nested(64)]])('is %s', (_, value) => {
    expect(isJsonData(value)).toBe(true);
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });

  it.each([
    ['a value that is not there', undefined], ['a function', () => 1], ['a number that JSON has no word for', Number.NaN], ['a big whole number', 1n],
    ['a date', new Date(0)], ['a map', new Map()], ['one that holds itself', round], ['65 levels', nested(65)],
    ['a list with a hole', holed], ['a list with a name', Object.assign([1], { more: 1 })], ['a record named by a symbol', { [Symbol('a')]: 1 }],
    ['a hidden cell', Object.defineProperty({}, 'a', { value: 1, enumerable: false })], ['one with such a value inside', { a: [{ b: undefined }] }],
  ])('is not %s', (_, value) => {
    expect(isJsonData(value)).toBe(false);
  });

  it('is found out without running a getter', () => {
    const get = vi.fn(() => 1);
    expect(isJsonData(Object.defineProperty({}, 'a', { get, enumerable: true }))).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });
});
