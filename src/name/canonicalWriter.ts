import {
  type Segment, PLAIN, DEFINITION, type Reading, MAX_TEXT_LENGTH, tooLong, whereIs, noText,
  isPlain, MAX_DEPTH, unreadable,
} from './canonicalMessages.js';
import { type ObserveNamedBytes, isBinary, asUint8Array } from './binary.js';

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
