/**
 * One reading of a row id (`rowIdText`): a table of cases, then a seeded
 * property over mixed number and text ids against an oracle that says when two
 * cells name the same row without asking the code.
 */
import { describe, expect, it } from 'vitest';
import { rowIdText } from './rowId.js';

/** mulberry32: a seeded generator, so a failure names the seed that made it. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('rowIdText — the cases', () => {
  it.each([
    ['r7', 'r7'],
    ['01', '01'],
    [' 1', ' 1'],
    ['', ''],
    [1, '1'],
    [42, '42'],
    [-7, '-7'],
    [0, '0'],
    [-0, '0'],
    [Number.MAX_SAFE_INTEGER, '9007199254740991'],
    [Number.MIN_SAFE_INTEGER, '-9007199254740991'],
    [0.1, '0.1'],
    [0.1 + 0.2, '0.30000000000000004'],
    [-2.5e-7, '-2.5e-7'],
    [Number.MAX_SAFE_INTEGER + 1, undefined],
    [-(Number.MAX_SAFE_INTEGER + 1), undefined],
    [9007199254740993, undefined],
    [1e21, undefined],
    [Number.MAX_VALUE, undefined],
    [10n, '10'],
    [-7n, '-7'],
    [0n, '0'],
    [9007199254740993n, '9007199254740993'],
    [Number.NaN, undefined],
    [Infinity, undefined],
    [-Infinity, undefined],
    [true, undefined],
    [null, undefined],
    [undefined, undefined],
    [{ id: 1 }, undefined],
    [[1], undefined],
    [new Date(0), undefined],
  ])('%o names the row %o', (cell, id) => {
    expect(rowIdText(cell)).toBe(id);
  });
});

/** How many significant digits a decimal spelling carries (its mantissa's digits, leading and trailing zeros of the integer `0` aside). */
function digitsOf(text: string): number {
  const mantissa = text.replace(/^-/, '').replace(/e.*$/, '').replace('.', '').replace(/^0+/, '');
  return mantissa.replace(/0+$/, '').length || 1;
}

/** The fewest significant digits that read back as `n` (`toPrecision`, 1 to 17). */
function fewestDigits(n: number): number {
  for (let p = 1; p < 17; p += 1) if (Number(n.toPrecision(p)) === n) return p;
  return 17;
}

/**
 * The oracle: do two cells name the same row? Asked without the code's rule: a number names a row only between
 * -2^53 + 1 and 2^53 - 1 (compared as exact bigints, never through a float); then text equal to text, numbers equal
 * as numbers (0 and -0 alike), a whole number equal to a bigint by exact value, and a number or bigint beside text
 * that spells it as JavaScript does.
 */
function sameRow(a: unknown, b: unknown): boolean {
  const LIMIT = 2n ** 53n - 1n;
  const exact = (v: number): bigint | undefined => (Number.isInteger(v) ? BigInt(v) : undefined);
  const named = (v: unknown): boolean => {
    if (typeof v === 'string' || typeof v === 'bigint') return true;
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    const whole = exact(v);
    // a fraction is below 2^52 in size, so always within the limit
    return whole === undefined || (whole <= LIMIT && whole >= -LIMIT);
  };
  if (!named(a) || !named(b)) return false;
  const spell = (v: unknown): string => (typeof v === 'string' ? v : `${v as number | bigint}`);
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (typeof a === 'number' && typeof b === 'number') return a === b;
  if (typeof a === 'bigint' && typeof b === 'bigint') return a === b;
  if (typeof a === 'number' && typeof b === 'bigint') return exact(a) === b;
  if (typeof a === 'bigint' && typeof b === 'number') return exact(b) === a;
  return spell(a) === spell(b);
}

const POOL: readonly unknown[] = [
  '1', '01', '1.0', ' 1', '1e21', '1e+21', '0', '-0', '0.1', 'a', '', 'NaN', 'true', '9007199254740992', '9007199254740993', '42', '-7',
  1, 0, -0, 0.1, 1e21, 2.5, -7, 42, Number.NaN, Infinity, true, false, null, undefined, {},
  Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER + 1, 9007199254740993, -Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER - 1,
  1n, 0n, -7n, 42n, 9007199254740991n, 9007199254740992n, 9007199254740993n,
];

describe('rowIdText — the property', () => {
  it('two cells name the same row exactly when the oracle says so, over 3000 seeded pairs; a cell of no id is no row', () => {
    for (let seed = 1; seed <= 3000; seed += 1) {
      const rand = seeded(seed);
      const wide = (): number => Math.round((rand() - 0.5) * 2 ** Math.floor(rand() * 64));
      const pick = (): unknown => {
        const r = rand();
        if (r < 0.4) return POOL[Math.floor(rand() * POOL.length)];
        if (r < 0.6) return Math.round((rand() - 0.5) * 1e6) / 10 ** Math.floor(rand() * 8);
        // whole numbers from tiny to far past 2^53, as numbers, bigints and text
        if (r < 0.75) return wide();
        if (r < 0.85) return BigInt(wide());
        if (r < 0.9) return String(wide());
        return String(Math.floor(rand() * 100));
      };
      const [a, b] = [pick(), pick()];
      const [ia, ib] = [rowIdText(a), rowIdText(b)];
      const named = ia !== undefined && ib !== undefined;
      expect(named && ia === ib, `seed ${seed}: ${String(a)} / ${String(b)}`).toBe(sameRow(a, b));
      // read once: the text of an id is its own id
      if (ia !== undefined) expect(rowIdText(ia)).toBe(ia);
      // a whole number's id is its plain decimal: digits only, never an exponent
      if (typeof a === 'number' && Number.isInteger(a) && ia !== undefined) expect(ia, `seed ${seed}`).toMatch(/^-?\d+$/);
      // a number's id reads back as the number, in the fewest digits that do
      if (typeof a === 'number' && ia !== undefined) {
        expect(Number(ia), `seed ${seed}`).toBe(a === 0 ? 0 : a);
        expect(digitsOf(ia), `seed ${seed}: ${ia}`).toBe(fewestDigits(a));
      }
    }
  });
});
