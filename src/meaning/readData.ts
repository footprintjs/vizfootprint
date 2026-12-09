/**
 * Reading the app's table AS DATA: plain own data properties only. A getter is
 * never called, a Proxy trap that throws becomes a sentence, and every
 * property is asked for once. Each reader pushes what is wrong onto `problems`
 * and answers what it could read.
 */
import { quote } from '../name/quote.js';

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

/** What a field holds when it is a getter: already refused, and not to be named again as missing. */
export const UNREAD: unique symbol = Symbol('unread');

/** The most items a sentence names before it counts the rest. */
const NAMED = 5;

/** `"a"`, `"a" and "b"`, `"a", "b" and "c"`, … `and 3 more` past five. */
export function listed(items: readonly string[]): string {
  if (items.length > NAMED) return `${items.slice(0, NAMED).join(', ')} and ${String(items.length - NAMED)} more`;
  if (items.length === 1) return items[0]!;
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)!}`;
}

/** A key as a sentence names it. */
const keyWords = (key: string | symbol): string => (typeof key === 'symbol' ? 'a symbol key' : quote(key));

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
 * A plain array, read as data: at most `max` items (a longer list is refused
 * before any item is read), no key but its indices and `length`, no hole and
 * no getter. Answers the items it could read, or `undefined` when the list
 * itself cannot stand.
 */
export function readList(value: unknown, max: number, words: ListWords, problems: string[]): ListItem[] | undefined {
  const { subject, path, one, many } = words;
  try {
    if (!Array.isArray(value)) {
      problems.push(`${subject} is not a list (it is ${kindOf(value)})`);
      return undefined;
    }
    if (Object.getPrototypeOf(value) !== Array.prototype) {
      problems.push(`${subject} is not a plain list (its prototype is not Array.prototype)`);
      return undefined;
    }
    // An array's `length` is an own, non-configurable data property, so even a Proxy must report it.
    const length = (Reflect.getOwnPropertyDescriptor(value, 'length') as { value: number }).value;
    if (length > max) {
      problems.push(`${subject} holds ${String(length)} ${many} — at most ${String(max)}`);
      return undefined;
    }
    const extra = Reflect.ownKeys(value)
      .filter((key) => key !== 'length' && !(typeof key === 'string' && INDEX.test(key) && Number(key) < length))
      .map(keyWords);
    if (extra.length > 0) {
      problems.push(`${subject} holds ${listed(extra)}, which ${extra.length === 1 ? `is not a ${one}` : `are not ${many}`} — it holds ${many} only`);
    }
    const items: ListItem[] = [];
    for (let index = 0; index < length; index++) {
      const item = Reflect.getOwnPropertyDescriptor(value, String(index));
      if (item === undefined) problems.push(`${path}[${String(index)}] is missing (the list has a hole there)`);
      else if (!('value' in item)) problems.push(`${path}[${String(index)}] is a getter, not a value — the table is read as data`);
      else items.push({ index, value: item.value });
    }
    return items;
  } catch {
    problems.push(`${subject} could not be read: reading it threw`);
    return undefined;
  }
}

/**
 * A plain object (its prototype `Object.prototype` or `null`), read as data:
 * every own key is one of `known`, and each known key present holds a value,
 * not a getter (a getter is refused and its field holds {@link UNREAD}).
 * Answers the known fields, or `undefined` when the object itself cannot stand.
 */
export function readRecord(
  value: unknown,
  known: readonly string[],
  at: string,
  problems: string[],
): Map<string, unknown> | undefined {
  try {
    if (typeof value !== 'object' || value === null) {
      problems.push(`${at} is not a plain object (it is ${kindOf(value)})`);
      return undefined;
    }
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      problems.push(`${at} is not a plain object (${prototype === Array.prototype ? 'it is a list' : 'its prototype is not Object.prototype'})`);
      return undefined;
    }
    const fields = new Map<string, unknown>();
    const unknown: string[] = [];
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key === 'symbol' || !known.includes(key)) {
        unknown.push(keyWords(key));
        continue;
      }
      const field = Reflect.getOwnPropertyDescriptor(value, key);
      // A Proxy may list a key and then report no property under it: nothing is there to read.
      if (field === undefined) continue;
      if ('value' in field) fields.set(key, field.value);
      else {
        problems.push(`${at}.${key} is a getter, not a value — the table is read as data`);
        fields.set(key, UNREAD);
      }
    }
    if (unknown.length > 0) {
      problems.push(`${at} holds ${unknown.length === 1 ? 'a key' : 'keys'} a row does not have: ${listed(unknown)} — a row has ${listed(known)}`);
    }
    return fields;
  } catch {
    problems.push(`${at} could not be read: reading it threw`);
    return undefined;
  }
}
