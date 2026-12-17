import { QUOTE_LIMIT, quote } from './quote.js';
import { binaryKind, withArticle } from './binary.js';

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
export type Segment = string | number;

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
export interface Reading {
  readonly who: string;
  readonly definition: boolean;
}
export const PLAIN: Reading = { who: 'canonicalText', definition: false };
export const DEFINITION: Reading = { who: "the definition's revision", definition: true };

/** What a definition says to do with bytes that are not a `Uint8Array`. */
const WRAP_BYTES =
  'a definition holds bytes only as a Uint8Array: wrap them in one first, as new Uint8Array(buffer), or new Uint8Array(view.buffer, view.byteOffset, view.byteLength)';

/** The refusal for a value with no text, with the advice a caller can follow. */
export function noText(value: unknown, segments: readonly Segment[], reading: Reading): TypeError {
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
export const whereIs = (segments: readonly Segment[]): string => (segments.length === 0 ? 'the value' : `the value at ${pathText(segments)}`);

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
export const unreadable = (segments: readonly Segment[], doing: string, thrown: unknown, reading: Reading): TypeError =>
  new TypeError(`${reading.who}: ${whereIs(segments)} could not be read: ${doing} threw ${quote(messageOf(thrown), MESSAGE_LIMIT)}; pass a copy made of plain data.`);

/**
 * Rule 7's sentence under the definition's name, for caller code that threw
 * while a definition was handled after its walk (its freeze, `../def/seal.ts`),
 * so a build refuses that throw in the words it refuses one the walk met.
 */
export const definitionUnreadable = (segments: readonly Segment[], doing: string, thrown: unknown): string =>
  unreadable(segments, doing, thrown, DEFINITION).message;

/** The refusal past {@link MAX_TEXT_LENGTH} (rule 6). */
export const tooLong = (segments: readonly Segment[], what: string, reading: Reading): RangeError =>
  new RangeError(`${reading.who}: ${whereIs(segments)} ${what} the ${MAX_TEXT_LENGTH.toLocaleString('en-US')} characters a canonical text is written for; ${reading.definition ? 'hold a large payload in a source the dashboard reads (a file or http source, built with buildDashboardAsync) rather than inline in the definition' : 'name the data in smaller parts'}.`);

/** Is this a container the rule writes as an object: its prototype is exactly `Object.prototype` or `null`? */
export function isPlain(value: object): boolean {
  const proto = Object.getPrototypeOf(value) as object | null;
  return proto === null || proto === Object.prototype;
}
