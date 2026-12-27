/**
 * THE VALUES A HOST COMPUTED, AS DATA: `(key → value)` pairs, and what a list of them has to be. They are judged here
 * without a table and without the act that joins them (`../calculations/derived/keyed.ts`).
 */
import type { DeriveType } from './types.js';

/** A key a host may name a row by: text or a finite number, matched by value and kind. */
export type KeyedKey = string | number;

/** A value a host computed: a finite number, text or true/false. A key left out is a missing cell. */
export type KeyedValue = number | string | boolean;

/** One `(key → value)` pair. */
export type KeyedPair = readonly [key: KeyedKey, value: KeyedValue];

const KIND_WORDS: Readonly<Record<DeriveType, string>> = { number: 'a number', string: 'text', boolean: 'true or false', date: 'a date' };

/** What kind of value this is, in the words a refusal uses, or `undefined` when it is not a value a pair may hold. */
function valueKind(value: unknown): Exclude<DeriveType, 'date'> | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? 'number' : undefined;
  if (typeof value === 'string') return 'string';
  if (typeof value === 'boolean') return 'boolean';
  return undefined;
}

function isKey(key: unknown): key is KeyedKey {
  return typeof key === 'string' || (typeof key === 'number' && Number.isFinite(key));
}

function quote(key: unknown): string {
  return typeof key === 'string' ? JSON.stringify(key) : String(key);
}

/**
 * Judge the pairs as data. Total over `unknown`: the ONE sentence for the first
 * problem, or `undefined` when they are pairs this act can join. Linear.
 */
export function judgeKeyedValues(values: unknown): string | undefined {
  if (!Array.isArray(values) || values.length === 0) return 'must be a non-empty list of [key, value] pairs';
  const seen = new Set<KeyedKey>();
  let kind: Exclude<DeriveType, 'date'> | undefined;
  for (let at = 0; at < values.length; at += 1) {
    const pair: unknown = values[at];
    if (!Array.isArray(pair) || pair.length !== 2) return `[${String(at)}] must be a [key, value] pair`;
    const [key, value] = pair as readonly unknown[];
    if (!isKey(key)) return `[${String(at)}] has a key that is neither text nor a finite number`;
    if (seen.has(key)) return `[${String(at)}] repeats the key ${quote(key)} — one key has one value`;
    seen.add(key);
    const here = valueKind(value);
    if (here === undefined) return `[${String(at)}] has a value that is not a finite number, text or true/false — leave a key out to leave its cell missing`;
    kind ??= here;
    if (here !== kind) return `[${String(at)}] holds ${KIND_WORDS[here]}, and the values before it hold ${KIND_WORDS[kind]} — one column holds one kind of value`;
  }
  return undefined;
}

/** The type the values land as — one kind, by {@link judgeKeyedValues}. */
export function typeOf(values: readonly KeyedPair[]): DeriveType {
  return valueKind(values[0]![1])!;
}
