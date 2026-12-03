/**
 * Seeded generators for this folder's property tests: strings that reach every
 * UTF-8 length and every surrogate case, JSON values, the values beyond JSON
 * that the canonical rule writes, and chunkings. Seeded (`../fdr/rng.ts`), so a
 * failure names its seed and runs again the same.
 */
import { mulberry32 } from '../fdr/rng.js';

export type Random = () => number;

export const seeded = (seed: number): Random => mulberry32(seed);

/** An integer in [0, n). */
export const below = (random: Random, n: number): number => Math.floor(random() * n);

const pick = <T>(random: Random, items: readonly T[]): T => items[below(random, items.length)]!;

/** Code units of every UTF-8 length, the edges between them, both surrogate halves, and the characters JSON escapes. */
const UNITS = {
  ascii: ['a', 'Z', '0', ' ', '}', '\u007f', '"', '\\', '\n', '\u0000', '\u001f'],
  two: ['\u0080', 'é', 'ö', '߿'],
  three: ['ࠀ', '€', ' ', 'דּ', '�', '￿', ''],
  pair: ['𐀀', '😀', '􏿿', '𝄞'],
} as const;
const LONE = ['\ud800', '\udbff', '\udc00', '\udfff'] as const;

/** A well-formed string: no lone surrogate. */
export function wellFormedString(random: Random, maxUnits = 24): string {
  const pools = [UNITS.ascii, UNITS.ascii, UNITS.two, UNITS.three, UNITS.pair];
  let text = '';
  const n = below(random, maxUnits + 1);
  for (let i = 0; i < n; i++) text += pick(random, pick(random, pools));
  return text;
}

/** Any string, lone surrogates included, so a high half meets every kind of next unit. */
export function anyString(random: Random, maxUnits = 24): string {
  let text = '';
  const n = below(random, maxUnits + 1);
  for (let i = 0; i < n; i++) text += below(random, 4) === 0 ? pick(random, LONE) : wellFormedString(random, 2);
  return text;
}

/** Keys a reader might expect to be special, and are not. */
const KEYS = ['a', 'b', 'id', '__proto__', 'constructor', 'toString', 'hasOwnProperty', '', '1', '10', '2', 'ö', '€', '😀', 'דּ', '\r', 'a b'] as const;

/** A finite number from every region `String(n)` prints differently. */
export function finiteNumber(random: Random): number {
  return pick(random, [
    () => below(random, 2001) - 1000,
    () => (random() - 0.5) * 1e6,
    () => random() * 1e-9,
    () => random() * 1e25,
    () => -random() * 1e-300,
    () => pick(random, [-0, 0, 5e-324, 1.7976931348623157e308, 0.1 + 0.2, 1e21, 1e-7, Number.MAX_SAFE_INTEGER]),
  ])();
}

/** Set a key as an own, enumerable data property, `__proto__` included. */
function own(record: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(record, key, { value, enumerable: true, writable: true, configurable: true });
}

/** JSON data: null, booleans, finite numbers, well-formed strings, arrays and plain objects. */
export function jsonValue(random: Random, depth = 4): unknown {
  const choice = below(random, depth > 0 ? 7 : 4);
  if (choice === 0) return null;
  if (choice === 1) return random() < 0.5;
  if (choice === 2) return finiteNumber(random);
  if (choice === 3) return wellFormedString(random);
  if (choice === 4) return Array.from({ length: below(random, 5) }, () => jsonValue(random, depth - 1));
  const record: Record<string, unknown> = {};
  const n = below(random, 6);
  for (let i = 0; i < n; i++) own(record, below(random, 3) === 0 ? wellFormedString(random, 6) : pick(random, KEYS), jsonValue(random, depth - 1));
  return record;
}

/**
 * JSON data plus what the canonical rule writes beyond JSON and today's stable
 * text also accepts: keys holding `undefined`, `undefined` in arrays, and Dates.
 */
export function extendedValue(random: Random, depth = 4): unknown {
  const choice = below(random, depth > 0 ? 6 : 3);
  if (choice === 0) return undefined;
  if (choice === 1) return new Date(below(random, 4e12));
  if (choice === 2) return jsonValue(random, 0);
  if (choice === 3) return Array.from({ length: below(random, 5) }, () => extendedValue(random, depth - 1));
  const record: Record<string, unknown> = {};
  const n = below(random, 6);
  for (let i = 0; i < n; i++) own(record, pick(random, KEYS), extendedValue(random, depth - 1));
  return record;
}

/** Cut a length into consecutive pieces at random points, empty pieces included: the [start, end) of each. */
export function chunking(random: Random, length: number): Array<readonly [number, number]> {
  const cuts = [0];
  for (let at = 0; at < length; ) {
    at = Math.min(length, at + below(random, below(random, 3) === 0 ? 3 : 70));
    cuts.push(at);
  }
  return cuts.slice(1).map((end, i) => [cuts[i]!, end] as const);
}
