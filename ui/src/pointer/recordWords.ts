/**
 * THE RECORD'S WORDS FOR ONE PLAIN SELECT OR FILTER, as the commit chip and the
 * history say it (`vizfootprint/session` · `actWords`): `n = 2`, `n = at least 1,
 * less than 2.5`. The pointer reads the session as types only, so the rule is
 * written here for the plain cases alone, and a generated test holds it equal to
 * `actWords` over them. Anything else (a date, a cleared value, a lane field, a
 * record view such as `link:…` or `sort:…`, a name or text with more than plain letters, digits, spaces, `_`, `.` and `-`)
 * is `undefined`: the caller says it in general words, never in words that could
 * differ from the record's.
 */

import { quote } from 'vizfootprint/def';
import { fieldName, type FieldWording } from './fieldWording.js';

/** Text said byte for byte by the record's sentence words: plain letters, digits, space, `_`, `.`, `-`, at most 40. */
const PLAIN = /^[A-Za-z0-9 _.-]{1,40}$/;

/** A name as these sentences say it: a plain one as it is, any other quoted by the library's one rule. */
export const plainName = (name: string): string => (PLAIN.test(name) ? name : quote(name));

/** The record's own lane fields, said by their lane, not as a column. */
const LANES: ReadonlySet<string> = new Set(['__analysis__', 'pValue']);

const round2 = (n: number): number => Math.round(n * 100) / 100;
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function scalar(value: unknown): string | undefined {
  if (isNumber(value)) return String(Number.isInteger(value) ? value : round2(value));
  if (typeof value === 'boolean') return String(value);
  if (value === '') return '""';
  return typeof value === 'string' && PLAIN.test(value) ? value : undefined;
}

type End = { readonly value: number; readonly exclusive: boolean } | null;

function end(raw: unknown): End | undefined {
  if (raw === null) return null;
  if (isNumber(raw)) return { value: raw, exclusive: false };
  if (raw !== null && typeof raw === 'object' && !Array.isArray(raw)) {
    const keys = Object.keys(raw);
    const value = (raw as { exclusive?: unknown }).exclusive;
    if (keys.length === 1 && keys[0] === 'exclusive' && isNumber(value)) return { value, exclusive: true };
  }
  return undefined;
}

function range(raw: unknown): string | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const lo = end(raw[0]);
  const hi = end(raw[1]);
  if (lo === undefined || hi === undefined) return undefined;
  if (lo === null && hi === null) return 'any value (no bound on either side)';
  const say = (e: NonNullable<End>): string => String(round2(e.value));
  let words: string;
  if (lo !== null && hi !== null && !lo.exclusive && !hi.exclusive) words = `${say(lo)} – ${say(hi)}`;
  else {
    const low = lo === null ? [] : [lo.exclusive ? `more than ${say(lo)}` : `at least ${say(lo)}`];
    const high = hi === null ? [] : [hi.exclusive ? `less than ${say(hi)}` : `up to ${say(hi)}`];
    words = [...low, ...high].join(', ');
  }
  return lo !== null && hi !== null && lo.value > hi.value ? `${words} (keeps no row: the low end is above the high end)` : words;
}

/** The record's words for a plain `select` of one value or `filter` of a number range; `undefined` outside those. */
export function recordWords(kind: 'select' | 'filter', viewId: string, field: string, value: unknown, wording?: FieldWording): string | undefined {
  if (!PLAIN.test(field) || LANES.has(field) || viewId.includes(':')) return undefined;
  const said = kind === 'filter' ? range(value) : scalar(value);
  if (said === undefined) return undefined;
  return `${plainName(fieldName(field, wording))} = ${said}`;
}
