/**
 * Reading the caller's values AS DATA: plain own data properties only. No code
 * of the caller's runs: a getter is never called, nothing read is compared,
 * counted or joined before its type is checked, a Proxy trap that throws
 * becomes a sentence, and every property is asked for once. Each reader adds
 * what is wrong to `problems` and answers what it could read.
 */
import { quote } from '../name/quote.js';
import type { Problems } from './problems.js';

/** How a value reads in a sentence, without running any of its code. */
export function kindOf(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'undefined':
      return 'undefined';
    case 'string':
      return 'text';
    case 'number':
      return 'a number';
    case 'boolean':
      return 'a boolean';
    case 'bigint':
      return 'a bigint';
    case 'symbol':
      return 'a symbol';
    case 'function':
      return 'a function';
    default:
      return 'an object';
  }
}

/** The most items a sentence names before it counts the rest. */
export const NAMED = 5;

/**
 * `a`, `a and b`, `a, b and c`, … and past {@link NAMED}, the first five and
 * `and 3 more`. Only the items named are put into words, so a long list costs
 * no more than a short one.
 */
export function listed<T>(items: readonly T[], words: (item: T) => string): string {
  const named = items.slice(0, NAMED).map(words);
  if (items.length > NAMED) return `${named.join(', ')} and ${String(items.length - NAMED)} more`;
  if (named.length === 1) return named[0]!;
  return `${named.slice(0, -1).join(', ')} and ${named.at(-1)!}`;
}

/** Text as a sentence quotes it (`../name/quote.ts`, at its own limit). */
export const quoted = (text: string): string => quote(text);

/** A key as a sentence names it. */
export const keyWords = (key: string | symbol): string => (typeof key === 'symbol' ? 'a symbol key' : quote(key));

const INDEX = /^(?:0|[1-9]\d*)$/;

/** One item of a list, with the index it stands at. */
export interface ListItem {
  readonly index: number;
  readonly value: unknown;
}

/** What a list is called in a sentence: its subject (`the table`), its path (`table`) and its items (`row`, `rows`). */
export interface ListWords {
  readonly subject: string;
  readonly path: string;
  readonly one: string;
  readonly many: string;
}

/**
 * A plain array, read as data: a `length` that is a whole number of at most
 * `max` (checked before anything else is asked: a longer list is refused
 * before any item is read), no key but its indices and `length`, no hole and
 * no getter. Answers the items it could read, or `undefined` when the list
 * itself cannot stand.
 */
export function readList(value: unknown, max: number, words: ListWords, problems: Problems): ListItem[] | undefined {
  const { subject, path, one, many } = words;
  try {
    if (!Array.isArray(value)) {
      problems.add(`${subject} is not a list (it is ${kindOf(value)})`);
      return undefined;
    }
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      problems.add(`${subject} is not a plain list (its prototype is not Array.prototype)`);
      return undefined;
    }
    // A Proxy may report any `length`: its type is checked before it is compared or counted.
    const length: unknown = Reflect.getOwnPropertyDescriptor(value, 'length')?.value;
    if (typeof length !== 'number' || !Number.isInteger(length) || length < 0) {
      problems.add(`${subject} is not a plain list (its length is not a whole number)`);
      return undefined;
    }
    if (length > max) {
      problems.add(`${subject} holds ${String(length)} ${many} — at most ${String(max)}`);
      return undefined;
    }
    const extra = Reflect.ownKeys(value).filter((key) => key !== 'length' && !(typeof key === 'string' && INDEX.test(key) && Number(key) < length));
    if (extra.length > 0) {
      problems.add(`${subject} holds ${listed(extra, keyWords)}, which ${extra.length === 1 ? `is not ${/^[aeiou]/i.test(one) ? 'an' : 'a'} ${one}` : `are not ${many}`} — it holds ${many} only`);
    }
    const items: ListItem[] = [];
    for (let index = 0; index < length; index++) {
      const item = Reflect.getOwnPropertyDescriptor(value, String(index));
      if (item === undefined) problems.add(`${path}[${String(index)}] is missing (the list has a hole there)`);
      else if (!('value' in item)) problems.add(`${path}[${String(index)}] is a getter, not a value — it is read as data`);
      else items.push({ index, value: item.value });
    }
    return items;
  } catch {
    problems.add(`${subject} could not be read: reading it threw`);
    return undefined;
  }
}

/** What a field holds when it is a getter: already refused, and not to be named again as missing. */
export const UNREAD: unique symbol = Symbol('unread');

/** Keys besides those read: refused, naming what holds them (`{ noun: 'row' }`), or never asked for (`'ignore'`). */
export type OtherKeys = { readonly noun: string } | 'ignore';

/**
 * A plain object (its prototype `Object.prototype` or `null`), read as data:
 * each of `known` that is present holds a value, not a getter (a getter is
 * refused and its field holds {@link UNREAD}). Other keys are refused in one
 * sentence (`{ noun }`) or never asked for (`'ignore'`). Answers the known fields, or `undefined` when the object
 * itself cannot stand.
 */
export function readFields(value: unknown, known: readonly string[], others: OtherKeys, at: string, problems: Problems): Map<string, unknown> | undefined {
  try {
    if (typeof value !== 'object' || value === null) {
      problems.add(`${at} is not a plain object (it is ${kindOf(value)})`);
      return undefined;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      problems.add(`${at} is not a plain object (${prototype === Array.prototype ? 'it is a list' : 'its prototype is not Object.prototype'})`);
      return undefined;
    }
    let keys: readonly string[] = known;
    if (others !== 'ignore') {
      const own = Reflect.ownKeys(value);
      const unknown = own.filter((key) => typeof key === 'symbol' || !known.includes(key));
      if (unknown.length > 0) {
        const noun = others.noun;
        problems.add(`${at} holds ${unknown.length === 1 ? 'a key' : 'keys'} a ${noun} does not have: ${listed(unknown, keyWords)} — a ${noun} has ${listed(known, String)}`);
      }
      keys = known.filter((key) => own.includes(key));
    }
    const fields = new Map<string, unknown>();
    for (const key of keys) {
      const field = Reflect.getOwnPropertyDescriptor(value, key);
      // Absent, or a Proxy that lists a key and then reports no property under it: nothing is there to read.
      if (field === undefined) continue;
      if ('value' in field) fields.set(key, field.value);
      else {
        problems.add(`${at}.${key} is a getter, not a value — it is read as data`);
        fields.set(key, UNREAD);
      }
    }
    return fields;
  } catch {
    problems.add(`${at} could not be read: reading it threw`);
    return undefined;
  }
}
