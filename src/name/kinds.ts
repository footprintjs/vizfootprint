/**
 * THE KINDS OF CONTENT NAME — a short closed list, one per thing the library
 * names by its content (the inventory in the design of this folder).
 *
 * The kind is part of what is hashed (`vizfootprint:<kind>`, then U+0000, then
 * the content), so one text named as an answer and as a revision gives two
 * different names. It is also the start of the name a reader sees, so a reader
 * can tell names apart without hashing anything.
 *
 * Two kinds keep the one-letter prefix their names carry today, because
 * readers already tell those names apart by it: an answer's `a-` and a
 * revision's `r-` (each is compared against an `asOf` stamp `o-…` and a commit
 * id `s7`). Every other kind is written as its own word.
 */

import { quote } from './quote.js';

/** Kind → the prefix its names start with (`<prefix>-sha256:<64 hex>`). Frozen: no caller can add a kind or change a prefix. */
export const CONTENT_KINDS = Object.freeze({
  /** A served answer, without its delivery keys (`agent/answerName.ts`). */
  answer: 'a',
  /** A dashboard definition, as far as it is data (`def/revision.ts`). */
  revision: 'r',
  /** The body a data source read, when no ETag or Last-Modified vouches for it (`source/http.ts`). */
  data: 'data',
  /** A resource body, as the bytes or the text that arrived (`source/resource.ts`, the http fold, an inline resource). */
  resource: 'resource',
  /** One landed row of a growing source (`def/growing.ts`). */
  row: 'row',
  /** An inline table's payload, written in the definition (`source/inline.ts` · `inlineVersion`). */
  inline: 'inline',
} as const);

/** A kind of content name. */
export type ContentKind = keyof typeof CONTENT_KINDS;

/** The kinds, in the order a sentence lists them. */
const KIND_NAMES = Object.keys(CONTENT_KINDS) as readonly ContentKind[];

/** Is this one of the kinds? Own keys only, so `toString` or `__proto__` is not a kind. */
export const isContentKind = (kind: unknown): kind is ContentKind =>
  typeof kind === 'string' && Object.prototype.hasOwnProperty.call(CONTENT_KINDS, kind);

/** The refusal for anything else, naming what was given (bounded) and the whole list. */
export function unknownKind(caller: string, kind: unknown): TypeError {
  const given = typeof kind === 'string' ? quote(kind) : `a value of type ${typeof kind}`;
  const list = `${KIND_NAMES.slice(0, -1).join(', ')} and ${KIND_NAMES.at(-1)!}`;
  return new TypeError(`${caller}: ${given} is not a kind of content name; the kinds are ${list}.`);
}
