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

export { MAX_DEPTH, MAX_TEXT_LENGTH, definitionUnreadable } from './canonicalMessages.js';
export { canonicalText, canonicalDefinitionText } from './canonicalWriter.js';
