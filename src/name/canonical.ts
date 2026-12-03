/**
 * THE CANONICAL TEXT OF A VALUE — one text per value, the text its content
 * name is computed over. Written once, here and in `./README.md`.
 *
 * THE RULE
 *
 *  1. JSON data is written as RFC 8785 (the JSON Canonicalization Scheme)
 *     writes it: no whitespace; object keys sorted by their UTF-16 code units;
 *     a number as ECMAScript prints it (`String(n)`), so `-0` is `0`; a string
 *     as `JSON.stringify` quotes it, so a lone surrogate is escaped (`"\ud800"`).
 *  2. Beyond JSON:
 *     - a key whose value is `undefined` is dropped;
 *     - a hole or `undefined` in an array is `null`;
 *     - a value with a `toJSON` method is replaced by what `toJSON` returns
 *       (called once, with the key, as `JSON.stringify` calls it), and that
 *       result is written by this same rule without asking for its own
 *       `toJSON`; when it returns something with no text (a function, a
 *       bigint, a class instance…) the value is refused, as that thing would
 *       be; when it returns `undefined`, that is `undefined`: dropped under a
 *       key, `null` in an array, refused as the whole value;
 *     - `NaN`, `Infinity` and `-Infinity` are the bare tokens `NaN`,
 *       `Infinity` and `-Infinity`. The text is only ever hashed, so it need
 *       not be JSON, and a string is always quoted, so no token meets a string.
 *  3. Only plain objects (whose prototype is exactly `Object.prototype` or
 *     `null`) and arrays are containers. Everything with no rule above is
 *     REFUSED, with a sentence naming where it is: a bigint, a symbol, a function, a cycle, any
 *     other object (a `Map`, a `Set`, a class instance, a typed array…), and
 *     `undefined` as the whole value. A function is refused here; a caller that
 *     needs to name one gives it a text of its own before it calls this.
 *  4. What is read is what ordinary property reads see: own enumerable string
 *     keys, read once each in sorted order (a getter runs). Keys such as
 *     `__proto__`, `constructor` and `toString` are ordinary keys.
 *  5. Nesting deeper than {@link MAX_DEPTH} containers is refused. The walk
 *     keeps its own stack, so no depth up to the limit can overflow the call
 *     stack, however deep the caller already is.
 *
 * WHICH DIFFERENT VALUES SHARE A TEXT — the complete list. Two values have one
 * text exactly when they differ only in these ways:
 *   (a) the order of an object's keys;
 *   (b) `-0` against `0`;
 *   (c) a key holding `undefined` against no key at all;
 *   (d) in an array, a hole, `undefined` and `null`;
 *   (e) a value with `toJSON` against what its `toJSON` returns (a `Date` and
 *       its ISO string);
 *   (f) what property reads do not see: symbol keys, non-enumerable
 *       properties, what `Object.prototype` holds, an array's non-index
 *       properties, which of the two plain prototypes an object has, an array
 *       subclass against an array, a getter against the value it returns, a
 *       proxy against the object its traps describe, and identity (one object
 *       reached twice against two equal copies).
 * Every other difference changes the text: the grammar has one spelling per
 * string, per number and per token, and sorted keys are unique.
 */

import { QUOTE_LIMIT, quote } from './quote.js';

/** The deepest nesting of objects and arrays this text is written for; one more level is refused. */
export const MAX_DEPTH = 10_000;

/** A step on the way to a value: a key of an object, or an index of an array. */
type Segment = string | number;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** Where a value is, as a reader writes it: `$`, `$.rows[3].label`, `$["a b"]`. A long path keeps its first three and last four steps. */
function pathText(segments: readonly Segment[]): string {
  const step = (segment: Segment): string =>
    typeof segment === 'number' ? `[${String(segment)}]` : IDENTIFIER.test(segment) && segment.length <= QUOTE_LIMIT ? `.${segment}` : `[${quote(segment)}]`;
  if (segments.length <= 7) return `$${segments.map(step).join('')}`;
  const skipped = segments.length - 7;
  return `$${segments.slice(0, 3).map(step).join('')}…(${String(skipped)} more steps)…${segments.slice(-4).map(step).join('')}`;
}

/** What a value with no text is, in the words of a sentence. */
function describe(value: unknown): string {
  if (typeof value === 'bigint') return 'a bigint';
  if (typeof value === 'symbol') return 'a symbol';
  if (typeof value === 'function') return 'a function';
  if (value === undefined) return 'undefined';
  const tag = Object.prototype.toString.call(value).slice('[object '.length, -1);
  return tag === 'Object' ? 'an object that is not plain (its prototype is neither Object.prototype nor null, as for a class instance)' : `an object of the kind ${quote(tag)}`;
}

/** The refusal for a value with no text, with the advice a caller can follow. */
function noText(value: unknown, segments: readonly Segment[]): TypeError {
  const where = segments.length === 0 ? 'the value' : `the value at ${pathText(segments)}`;
  const advice =
    value === undefined
      ? 'pass null, or a value; inside an object a key holding undefined is dropped, and inside an array undefined is null'
      : 'write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out';
  return new TypeError(`canonicalText: ${where} is ${describe(value)}, which has no canonical text; ${advice}.`);
}

/** Is this a container the rule writes as an object: its prototype is exactly `Object.prototype` or `null`? */
function isPlain(value: object): boolean {
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || proto === Object.prototype;
}

/** A value after its `toJSON`, asked once at its position. */
function resolve(value: unknown, key: string): unknown {
  if ((typeof value === 'object' && value !== null) || typeof value === 'function') {
    const toJSON = (value as { toJSON?: unknown }).toJSON;
    if (typeof toJSON === 'function') return (toJSON as (key: string) => unknown).call(value, key);
  }
  return value;
}

/** An object or array being written: where it is, and how far through it the walk has come. */
interface Frame {
  readonly container: object;
  readonly segment: Segment | undefined;
  /** The sorted keys of an object; `undefined` for an array. */
  readonly keys: readonly string[] | undefined;
  readonly length: number;
  next: number;
  wrote: boolean;
}

/**
 * The canonical text of a value, by the rule in this file's header. Throws a
 * `TypeError` naming the path of a value with no text, and a `RangeError` past
 * {@link MAX_DEPTH}.
 */
export function canonicalText(value: unknown): string {
  const parts: string[] = [];
  const stack: Frame[] = [];
  const open = new Set<object>();

  const pathTo = (segment: Segment | undefined): Segment[] => {
    const segments: Segment[] = [];
    for (const frame of stack) if (frame.segment !== undefined) segments.push(frame.segment);
    if (segment !== undefined) segments.push(segment);
    return segments;
  };

  /** Write one resolved value: a token, or a container opened onto the stack. */
  const write = (item: unknown, segment: Segment | undefined): void => {
    switch (typeof item) {
      case 'string':
        parts.push(JSON.stringify(item));
        return;
      case 'number':
        parts.push(String(item));
        return;
      case 'boolean':
        parts.push(item ? 'true' : 'false');
        return;
      case 'object':
        if (item === null) {
          parts.push('null');
          return;
        }
        break;
      default:
        throw noText(item, pathTo(segment));
    }
    const isArray = Array.isArray(item);
    if (!isArray && !isPlain(item)) throw noText(item, pathTo(segment));
    if (open.has(item)) throw new TypeError(`canonicalText: the value at ${pathText(pathTo(segment))} is an object that contains itself (a cycle), which has no canonical text; pass a copy without the cycle.`);
    if (stack.length >= MAX_DEPTH) throw new RangeError(`canonicalText: the value at ${pathText(pathTo(segment))} is nested deeper than ${MAX_DEPTH.toLocaleString('en-US')} objects and arrays, which is past what a canonical text is written for; flatten it first.`);
    open.add(item);
    if (isArray) {
      parts.push('[');
      stack.push({ container: item, segment, keys: undefined, length: (item as unknown[]).length, next: 0, wrote: false });
    } else {
      parts.push('{');
      const keys = Object.keys(item).sort();
      stack.push({ container: item, segment, keys, length: keys.length, next: 0, wrote: false });
    }
  };

  const top = resolve(value, '');
  if (top === undefined) throw noText(undefined, []);
  write(top, undefined);

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]!;
    if (frame.next === frame.length) {
      parts.push(frame.keys === undefined ? ']' : '}');
      open.delete(frame.container);
      stack.pop();
      continue;
    }
    const index = frame.next++;
    if (frame.keys === undefined) {
      const item = resolve((frame.container as unknown[])[index], String(index));
      if (frame.wrote) parts.push(',');
      frame.wrote = true;
      if (item === undefined) parts.push('null');
      else write(item, index);
    } else {
      const key = frame.keys[index]!;
      const item = resolve((frame.container as Record<string, unknown>)[key], key);
      if (item === undefined) continue;
      if (frame.wrote) parts.push(',');
      frame.wrote = true;
      parts.push(JSON.stringify(key), ':');
      write(item, key);
    }
  }
  return parts.join('');
}
