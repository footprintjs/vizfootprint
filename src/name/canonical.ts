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
 *     other object (a `Map`, a `Set`, a class instance, a typed array or any
 *     other bytes, a proxy of anything but a plain object or an array, a plain
 *     object made in another realm…), and `undefined` as the whole value. A function is refused here, and so is
 *     every kind of bytes: only a definition's reading (rule 8) gives the two a text.
 *  4. What is read is what ordinary property reads see: own enumerable string
 *     keys, read once each in sorted order (a getter runs). Keys such as
 *     `__proto__`, `constructor` and `toString` are ordinary keys.
 *  5. Nesting deeper than {@link MAX_DEPTH} containers is refused. The walk
 *     keeps its own stack, so no depth up to the limit can overflow the call
 *     stack, however deep the caller already is.
 *  6. A text longer than {@link MAX_TEXT_LENGTH} UTF-16 units is refused. An
 *     array whose shortest possible text (one character per item, a comma
 *     between) would already pass it is refused before any of it is read, so
 *     `{ rows: new Array(2 ** 27) }` answers at once; a string or a key is
 *     measured before it is quoted. So the time and the memory of a call are
 *     linear in what it reads, and what it writes is bounded.
 *  7. Code of the caller's that throws while it is read (a getter, a proxy
 *     trap, a revoked proxy, a `toJSON`) is refused with a sentence naming
 *     where and quoting the thrown message, bounded. No raw error leaves.
 *  8. A DEFINITION'S READING ({@link canonicalDefinitionText}, which only the
 *     definition revision calls, `../def/revision.ts`) is this rule with two
 *     more tokens, because a dashboard definition may hold two things plain
 *     data has no text for:
 *     - a function is `[function "<its name>"]`, its own `name` read once and
 *       quoted as a string is (a function whose name is not a string is
 *       refused). Its body is never read, so two functions of one name share
 *       a text: the revision covers a definition only as far as it is data;
 *     - a `Uint8Array` of any realm (a Node `Buffer` too, read as bytes before
 *       its `toJSON` is asked) is `[bytes <its bytes as lowercase hex>]`. A
 *       `Uint8Array` whose bytes are gone is refused; any other bytes are
 *       refused with the way to wrap them in a `Uint8Array`.
 *     The two tokens begin `[function "` and `[bytes `. No array's text
 *     begins so (no value's text begins with `fu` or `b`), a string always
 *     begins with `"`, and the quoted name and the hex end where the token
 *     does: so neither token meets a string, an array, any other value or the
 *     other token. Everything else is read as rules 1 to 7 read it.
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
 * Under a definition's reading (rule 8), two more, and (e) never reaches bytes:
 *   (g) two functions of one name: only `name` is read, never the body, the
 *       function's other own properties or its prototype (a function that
 *       carries a callable `toJSON` is what that returns, by (e));
 *   (h) two `Uint8Array`s that hold the same bytes: their realm, a Node
 *       `Buffer` against a `Uint8Array`, a view into a larger buffer against
 *       a copy, their own non-index properties and any `toJSON` are not read.
 * Every other difference changes the text: the grammar has one spelling per
 * string, per number and per token, and sorted keys are unique.
 */

import { asUint8Array, binaryKind, isBinary, withArticle, type ObserveNamedBytes } from './binary.js';
import { QUOTE_LIMIT, quote } from './quote.js';

/** The deepest nesting of objects and arrays this text is written for; one more level is refused. */
export const MAX_DEPTH = 10_000;

/**
 * The longest canonical text written, in UTF-16 units: 2^26 (64 Mi), an eighth
 * of the longest string V8 can hold. Measured (`./README.md`, "Ceilings"): an
 * array of 4,194,304 holes writes 20,971,521 characters in about 0.36 s and
 * 0.6 GB; 16,777,216 holes write 83,886,081 in about 1.5 s and 1.7 GB; at
 * 67,108,864 V8 itself fails with a raw error.
 */
export const MAX_TEXT_LENGTH = 2 ** 26;

/** The longest thrown message a refusal quotes (rule 7), in UTF-16 units. */
const MESSAGE_LIMIT = 200;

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

/** The tag `Object.prototype.toString` gives a value, or `undefined` when asking runs code that throws (a `toStringTag` getter, a revoked proxy). */
function tagOf(value: object): string | undefined {
  try {
    return Object.prototype.toString.call(value).slice('[object '.length, -1);
  } catch {
    return undefined;
  }
}

/** An object that is neither plain nor an array, nor names itself otherwise: a proxy of bytes lands here, its traps unasked. */
const NOT_PLAIN =
  "an object whose prototype is not this realm's Object.prototype or null (a class instance, a proxy of anything but a plain object or an array, or a plain object made in another realm)";

/** What a value with no text is, in the words of a sentence. */
function describe(value: unknown): string {
  if (typeof value === 'bigint') return 'a bigint';
  if (typeof value === 'symbol') return 'a symbol';
  if (typeof value === 'function') return 'a function';
  if (value === undefined) return 'undefined';
  const bytes = binaryKind(value);
  if (bytes !== undefined) return `${withArticle(bytes)} (bytes)`;
  const tag = tagOf(value as object);
  return tag === undefined || tag === 'Object'
    ? NOT_PLAIN
    : `an object of the kind ${quote(tag)}`;
}

/**
 * Which reading a walk makes, and the words its refusals begin with: the plain
 * rule (rules 1 to 7), or a definition's reading (rule 8).
 */
interface Reading {
  readonly who: string;
  readonly definition: boolean;
}
const PLAIN: Reading = { who: 'canonicalText', definition: false };
const DEFINITION: Reading = { who: "the definition's revision", definition: true };

/** What a definition says to do with bytes that are not a `Uint8Array`. */
const WRAP_BYTES =
  'a definition holds bytes only as a Uint8Array: wrap them in one first, as new Uint8Array(buffer), or new Uint8Array(view.buffer, view.byteOffset, view.byteLength)';

/** The refusal for a value with no text, with the advice a caller can follow. */
function noText(value: unknown, segments: readonly Segment[], reading: Reading): TypeError {
  const what = describe(value);
  const advice =
    value === undefined
      ? 'pass null, or a value; inside an object a key holding undefined is dropped, and inside an array undefined is null'
      : binaryKind(value) !== undefined
        ? reading.definition ? WRAP_BYTES : 'name bytes with contentNameOfBytes, or write them as a string first'
        : `write it as a string, a number, a boolean, null, a plain object or an array first, or leave it out${what === NOT_PLAIN ? (reading.definition ? '; bytes behind a proxy are not read as bytes, so hold the bytes themselves' : '; bytes behind a proxy are not read as bytes, so pass the bytes themselves to contentNameOfBytes') : ''}`;
  return new TypeError(`${reading.who}: ${whereIs(segments)} is ${what}, which has no canonical text; ${advice}.`);
}

/** `the value`, or `the value at $.a[2]`. */
const whereIs = (segments: readonly Segment[]): string => (segments.length === 0 ? 'the value' : `the value at ${pathText(segments)}`);

/** The message of something thrown, as a sentence may quote it; reading it never throws in turn. */
function messageOf(thrown: unknown): string {
  try {
    if ((typeof thrown === 'object' && thrown !== null) || typeof thrown === 'function') {
      const message = (thrown as { message?: unknown }).message;
      return typeof message === 'string' ? message : `a thrown ${typeof thrown} with no message`;
    }
    return String(thrown);
  } catch {
    return 'a thrown value whose message could not be read';
  }
}

/** The refusal for caller code that threw while the walk read it (rule 7). */
const unreadable = (segments: readonly Segment[], doing: string, thrown: unknown, reading: Reading): TypeError =>
  new TypeError(`${reading.who}: ${whereIs(segments)} could not be read: ${doing} threw ${quote(messageOf(thrown), MESSAGE_LIMIT)}; pass a copy made of plain data.`);

/**
 * Rule 7's sentence under the definition's name, for caller code that threw
 * while a definition was handled after its walk (its freeze, `../def/seal.ts`),
 * so a build refuses that throw in the words it refuses one the walk met.
 */
export const definitionUnreadable = (segments: readonly Segment[], doing: string, thrown: unknown): string =>
  unreadable(segments, doing, thrown, DEFINITION).message;

/** The refusal past {@link MAX_TEXT_LENGTH} (rule 6). */
const tooLong = (segments: readonly Segment[], what: string, reading: Reading): RangeError =>
  new RangeError(`${reading.who}: ${whereIs(segments)} ${what} the ${MAX_TEXT_LENGTH.toLocaleString('en-US')} characters a canonical text is written for; ${reading.definition ? 'hold a large payload in a source the dashboard reads (a file or http source, built with buildDashboardAsync) rather than inline in the definition' : 'name the data in smaller parts'}.`);

/** Is this a container the rule writes as an object: its prototype is exactly `Object.prototype` or `null`? */
function isPlain(value: object): boolean {
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || proto === Object.prototype;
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
  return walk(value, PLAIN);
}

/**
 * Rule 8 for a definition revision. An observer receives the same byte snapshot written as hex.
 */
export function canonicalDefinitionText(definition: unknown, observeBytes?: ObserveNamedBytes): string {
  return walk(definition, DEFINITION, observeBytes);
}

/** Two hex digits per byte value, made once. */
const HEX = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'));

/** The bytes as lowercase hex, joined in pieces so no single concatenation grows past a few thousand characters at a time. */
function hexOf(bytes: Uint8Array): string {
  const pieces: string[] = [];
  for (let start = 0; start < bytes.length; start += 4096) {
    let piece = '';
    const end = Math.min(start + 4096, bytes.length);
    for (let i = start; i < end; i++) piece += HEX[bytes[i]!]!;
    pieces.push(piece);
  }
  return pieces.join('');
}

/** One walk, by one reading. */
function walk(value: unknown, reading: Reading, observeBytes?: ObserveNamedBytes): string {
  const parts: string[] = [];
  const stack: Frame[] = [];
  const open = new Set<object>();
  let written = 0;
  // where the walk is and what it is doing there, for the sentence when caller code throws (rule 7)
  let at: Segment | undefined;
  let doing = 'reading it';
  // set when this call refuses, so the catch below never mistakes its own refusal for a throw of caller code (a
  // nested call's refusal IS caller code). A flag, not the error kept for comparison: caller code may throw undefined.
  let refusing = false;
  const refuse = <E extends Error>(error: E): E => {
    refusing = true;
    return error;
  };

  const pathTo = (segment: Segment | undefined): Segment[] => {
    const segments: Segment[] = [];
    for (const frame of stack) if (frame.segment !== undefined) segments.push(frame.segment);
    if (segment !== undefined) segments.push(segment);
    return segments;
  };

  /** A value after its `toJSON`, asked once at its position. */
  const resolve = (item: unknown, key: string): unknown => {
    // a definition reads bytes as bytes (rule 8), before a Node Buffer's toJSON could turn them into an object of indexes
    if (reading.definition && ArrayBuffer.isView(item)) return item;
    if ((typeof item === 'object' && item !== null) || typeof item === 'function') {
      doing = 'reading its toJSON method';
      let toJSON: unknown;
      try {
        toJSON = (item as { toJSON?: unknown }).toJSON;
      } catch (thrown) {
        // a raw buffer whose toJSON getter throws is still refused as bytes, with the way to wrap them
        if (reading.definition && isBinary(item)) return item;
        throw thrown;
      }
      if (typeof toJSON === 'function') {
        // a raw buffer is refused as bytes, never read through a toJSON; asked only here, because the check that knows one
        // throws for an object that is not one, and a throw for each row made a definition's reading five times the plain one
        if (reading.definition && isBinary(item)) return item;
        doing = 'calling its toJSON method';
        return (toJSON as (key: string) => unknown).call(item, key);
      }
    }
    return item;
  };

  /** A token, counted; past the ceiling it is refused where it is (rule 6). */
  const emit = (text: string, segment: Segment | undefined): void => {
    written += text.length;
    if (written > MAX_TEXT_LENGTH) throw refuse(tooLong(pathTo(segment), 'is where the text passes', reading));
    parts.push(text);
  };

  /** A string (or, with `role` "key", a key at its object), measured before it is quoted, so no huge text is quoted past the ceiling. */
  const quoted = (text: string, segment: Segment | undefined, role: string): void => {
    if (written + text.length + 2 > MAX_TEXT_LENGTH) throw refuse(tooLong(pathTo(segment), `holds ${role} of ${text.length.toLocaleString('en-US')} characters, which would pass`, reading));
    emit(JSON.stringify(text), segment);
  };

  /** A function under a definition's reading (rule 8): `[function "<name>"]`, its name read once and its body never. */
  const functionToken = (fn: { name?: unknown }, segment: Segment | undefined): void => {
    doing = 'reading its name';
    const name = fn.name;
    if (typeof name !== 'string') {
      throw refuse(new TypeError(`${reading.who}: ${whereIs(pathTo(segment))} is a function whose name is not a string, which has no canonical text; give it a name that is a string, or leave it out.`));
    }
    emit('[function ', segment);
    quoted(name, segment, 'a function name');
    emit(']', segment);
  };

  /** Write one resolved value: a token, or a container opened onto the stack. */
  const write = (item: unknown, segment: Segment | undefined): void => {
    switch (typeof item) {
      case 'string':
        quoted(item, segment, 'a string');
        return;
      case 'number':
        emit(String(item), segment);
        return;
      case 'boolean':
        emit(item ? 'true' : 'false', segment);
        return;
      case 'object':
        if (item === null) {
          emit('null', segment);
          return;
        }
        break;
      case 'function':
        if (reading.definition) {
          functionToken(item as { name?: unknown }, segment);
          return;
        }
        throw refuse(noText(item, pathTo(segment), reading));
      default:
        throw refuse(noText(item, pathTo(segment), reading));
    }
    if (reading.definition) {
      const bytes = asUint8Array(item);
      if (bytes === 'gone') {
        throw refuse(new TypeError(`${reading.who}: ${whereIs(pathTo(segment))} is a Uint8Array whose bytes are gone: its buffer was detached (transferred), or shrank past the view. Bytes that are gone are not empty content; build the dashboard before the buffer is transferred or resized.`));
      }
      if (bytes !== undefined) {
        // `[bytes ` and `]`, then two hex digits a byte: measured before the hex is made
        if (written + 8 + 2 * bytes.length > MAX_TEXT_LENGTH) throw refuse(tooLong(pathTo(segment), `holds ${bytes.length.toLocaleString('en-US')} bytes, whose text would pass`, reading));
        const named = observeBytes === undefined ? bytes : bytes.slice();
        emit(`[bytes ${hexOf(named)}]`, segment);
        observeBytes?.(pathTo(segment), named);
        return;
      }
    }
    doing = 'asking what kind of object it is';
    const isArray = Array.isArray(item);
    if (!isArray && !isPlain(item)) throw refuse(noText(item, pathTo(segment), reading));
    if (open.has(item)) throw refuse(new TypeError(`${reading.who}: ${whereIs(pathTo(segment))} is an object that contains itself (a cycle), which has no canonical text; pass a copy without the cycle.`));
    if (stack.length >= MAX_DEPTH) throw refuse(new RangeError(`${reading.who}: ${whereIs(pathTo(segment))} is nested deeper than ${MAX_DEPTH.toLocaleString('en-US')} objects and arrays, which is past what a canonical text is written for; flatten it first.`));
    if (isArray) {
      doing = 'reading its length';
      const length = (item as unknown[]).length;
      if (!Number.isSafeInteger(length) || length < 0) {
        throw refuse(new TypeError(`${reading.who}: ${whereIs(pathTo(segment))} is an array whose length reads as ${typeof length === 'number' ? String(length) : `a ${typeof length}`}, which is not a count; pass a copy made of plain data.`));
      }
      // the shortest text of n items is one character each and a comma between, inside the brackets
      if (written + 2 * length + 1 > MAX_TEXT_LENGTH) throw refuse(tooLong(pathTo(segment), `is an array of ${length.toLocaleString('en-US')} items, whose text would pass`, reading));
      open.add(item);
      written += 1;
      parts.push('[');
      stack.push({ container: item, segment, keys: undefined, length, next: 0, wrote: false });
    } else {
      doing = 'listing its keys';
      const keys = Object.keys(item).sort();
      open.add(item);
      written += 1;
      parts.push('{');
      stack.push({ container: item, segment, keys, length: keys.length, next: 0, wrote: false });
    }
  };

  try {
    const top = resolve(value, '');
    if (top === undefined) throw refuse(noText(undefined, [], reading));
    write(top, undefined);

    while (stack.length > 0) {
      const frame = stack[stack.length - 1]!;
      if (frame.next === frame.length) {
        written += 1;
        parts.push(frame.keys === undefined ? ']' : '}');
        open.delete(frame.container);
        stack.pop();
        continue;
      }
      const index = frame.next++;
      if (frame.keys === undefined) {
        at = index;
        doing = 'reading it';
        const item = resolve((frame.container as unknown[])[index], String(index));
        if (frame.wrote) {
          written += 1;
          parts.push(',');
        }
        frame.wrote = true;
        if (item === undefined) emit('null', index);
        else write(item, index);
      } else {
        const key = frame.keys[index]!;
        at = key;
        doing = 'reading it';
        const item = resolve((frame.container as Record<string, unknown>)[key], key);
        if (item === undefined) continue;
        if (frame.wrote) {
          written += 1;
          parts.push(',');
        }
        frame.wrote = true;
        quoted(key, undefined, 'a key');
        written += 1;
        parts.push(':');
        write(item, key);
      }
    }
  } catch (thrown) {
    if (refusing) throw thrown;
    throw unreadable(pathTo(at), doing, thrown, reading);
  }
  if (written > MAX_TEXT_LENGTH) throw tooLong([], 'has a text that passes', reading);
  return parts.join('');
}
