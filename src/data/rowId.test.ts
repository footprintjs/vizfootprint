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
    [-0, '0'],
    [0.1, '0.1'],
    [0.1 + 0.2, '0.30000000000000004'],
    [1e21, '1e+21'],
    [-2.5e-7, '-2.5e-7'],
    [Number.NaN, undefined],
    [Infinity, undefined],
    [-Infinity, undefined],
    [true, undefined],
    [null, undefined],
    [undefined, undefined],
    [{ id: 1 }, undefined],
    [[1], undefined],
    [10n, undefined],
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

/** The oracle: do two cells name the same row? Text equal to text; a number equal to a number (0 and -0 alike); a number and text that spells it as JavaScript does. */
function sameRow(a: unknown, b: unknown): boolean {
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
  if (typeof a === 'string' && typeof b === 'string') return a === b;
  if (num(a) && num(b)) return a === b;
  if (num(a) && typeof b === 'string') return b === `${a}`;
  if (num(b) && typeof a === 'string') return a === `${b}`;
  return false;
}

const POOL: readonly unknown[] = ['1', '01', '1.0', ' 1', '1e21', '1e+21', '0', '-0', '0.1', 'a', '', 'NaN', 'true', 1, 0, -0, 0.1, 1e21, 2.5, -7, Number.NaN, Infinity, true, false, null, undefined, {}];

describe('rowIdText — the property', () => {
  it('two cells name the same row exactly when the oracle says so, over 3000 seeded pairs; a cell of no id is no row', () => {
    for (let seed = 1; seed <= 3000; seed += 1) {
      const rand = seeded(seed);
      const pick = (): unknown => (rand() < 0.5 ? POOL[Math.floor(rand() * POOL.length)] : rand() < 0.5 ? Math.round((rand() - 0.5) * 1e6) / 10 ** Math.floor(rand() * 8) : String(Math.floor(rand() * 100)));
      const [a, b] = [pick(), pick()];
      const [ia, ib] = [rowIdText(a), rowIdText(b)];
      const named = ia !== undefined && ib !== undefined;
      expect(named && ia === ib, `seed ${seed}: ${String(a)} / ${String(b)}`).toBe(sameRow(a, b));
      // read once: the text of an id is its own id
      if (ia !== undefined) expect(rowIdText(ia)).toBe(ia);
      // a number's id reads back as the number, in the fewest digits that do
      if (typeof a === 'number' && ia !== undefined) {
        expect(Number(ia), `seed ${seed}`).toBe(a === 0 ? 0 : a);
        expect(digitsOf(ia), `seed ${seed}: ${ia}`).toBe(fewestDigits(a));
      }
    }
  });
});
