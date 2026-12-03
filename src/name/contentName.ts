/**
 * THE CONTENT NAME — the library's one name for content: `<kind>-sha256:<64
 * lowercase hex>`, the SHA-256 of
 *
 *     the UTF-8 of `vizfootprint:<kind>`, one U+0000 byte, then the content's bytes
 *
 * The kind in the hashed bytes keeps two kinds of one content apart, as Git
 * hashes `blob <length>\0` before a file; the algorithm in the written name
 * lets the function change again without two meanings for one string, as
 * Subresource Integrity writes `sha256-`. Never truncated.
 *
 * THREE DOORS, AND THE CALLER SAYS WHICH. The door never guesses from the
 * JavaScript type whether it was handed content or a value: a party who could
 * choose whether a caller sees the string `'5'` or the number `5` would
 * otherwise make two different things share a name.
 *  - {@link contentName}: a VALUE. Always its canonical text (`./canonical.ts`);
 *    a string value is quoted and escaped like any other, so `'5'` and `5`
 *    have two names. Bytes are refused here, naming the bytes door.
 *  - {@link contentNameOfText}: a TEXT that is itself the content (a served
 *    body, a canonical text the caller already holds), as UTF-8 (`./utf8.ts`:
 *    a lone surrogate as its own three bytes).
 *  - {@link contentNameOfBytes}: BYTES that are the content, as they are: a
 *    `Uint8Array` of any realm (a `vm` context, another frame) or a Node
 *    `Buffer`, known by what it is (`./binary.ts`), never by `instanceof`.
 *    Only a `Uint8Array`: any other view or a raw buffer is refused with the
 *    way to wrap it in one, so no bytes are read under a reading the caller
 *    did not choose. A `Uint8Array` whose bytes are gone (its buffer detached,
 *    or a resizable buffer shrunk past it) is refused: gone is not empty.
 *
 * THE LAWS: `contentName(k, v) === contentNameOfText(k, canonicalText(v))`; a
 * text and the bytes of its UTF-8 have one name; and the two content doors are
 * {@link contentNameFold} run to the end, so a body folded as it arrives gets
 * the name the whole body would.
 */
import { asUint8Array, binaryKind, withArticle } from './binary.js';
import { canonicalText } from './canonical.js';
import { CONTENT_KINDS, isContentKind, unknownKind, type ContentKind } from './kinds.js';
import { sha256Fold } from './sha256.js';
import { utf8Fold } from './utf8.js';

/** A name in flight: push the content as it arrives, then ask for the name. */
export interface ContentNameFold {
  /** A piece of a text, in arrival order (a surrogate pair may be split between two pieces). */
  text(piece: string): void;
  /** A chunk of bytes, in arrival order. */
  bytes(chunk: Uint8Array): void;
  /** The name of everything pushed. The fold takes nothing more after it; asked again, it gives the same name. */
  name(): string;
}

/** Two lowercase hex digits per byte value. */
const HEX = Array.from({ length: 256 }, (_, byte) => byte.toString(16).padStart(2, '0'));

/** The bytes every name of a kind starts from: `vizfootprint:<kind>` and U+0000, made once per kind. Kinds are ASCII words. */
const DOMAINS = Object.fromEntries(
  Object.keys(CONTENT_KINDS).map((kind) => [kind, Uint8Array.from(`vizfootprint:${kind}\u0000`, (char) => char.charCodeAt(0))]),
) as Readonly<Record<ContentKind, Uint8Array>>;

/** Start a name of this kind: push text pieces or byte chunks as they arrive, then ask for the name. */
export function contentNameFold(kind: ContentKind): ContentNameFold {
  if (!isContentKind(kind)) throw unknownKind('contentNameFold', kind);
  const digest = sha256Fold();
  digest.bytes(DOMAINS[kind]);
  const encoder = utf8Fold((chunk) => digest.bytes(chunk));
  let named: string | undefined;

  const refuseAfterName = (door: string): void => {
    if (named !== undefined) throw new TypeError(`contentNameFold: ${door}() came after name(); this fold has already given its name, so start a new fold for more content.`);
  };

  return {
    text: (piece) => {
      refuseAfterName('text');
      if (typeof piece !== 'string') throw new TypeError(`contentNameFold: text() takes a string, and was given a value of type ${typeof piece}; pass bytes to bytes().`);
      encoder.text(piece);
    },
    bytes: (chunk) => {
      refuseAfterName('bytes');
      const view = asUint8Array(chunk);
      if (view === undefined) throw notBytes('contentNameFold: bytes() takes', chunk, 'pass text to text()');
      if (view === 'gone') throw goneBytes('contentNameFold: bytes() was given');
      encoder.end();
      digest.bytes(view);
    },
    name: () => {
      if (named === undefined) {
        encoder.end();
        let hex = '';
        for (const byte of digest.digest()) hex += HEX[byte]!;
        named = `${CONTENT_KINDS[kind]}-sha256:${hex}`;
      }
      return named;
    },
  };
}

/** Describe a value a door refuses, in the words of a sentence: bytes by their kind, anything else by its type. */
const given = (value: unknown): string => {
  if (value === null) return 'null';
  const kind = binaryKind(value);
  return kind === undefined ? `a value of type ${typeof value}` : withArticle(kind);
};

/**
 * The refusal of a value that is not a `Uint8Array`, at a door that names
 * bytes. Bytes of another kind are told how to wrap them; anything else gets
 * the door's `otherwise`.
 */
function notBytes(door: string, value: unknown, otherwise: string): TypeError {
  const kind = binaryKind(value);
  const wrap =
    kind === undefined
      ? otherwise
      : kind.endsWith('Buffer')
        ? 'wrap it in one first, as new Uint8Array(buffer), to name the bytes it holds'
        : 'wrap its bytes in one first, as new Uint8Array(view.buffer, view.byteOffset, view.byteLength), to name them as they lie in memory';
  return new TypeError(`${door} the bytes of a Uint8Array, and was given ${given(value)}; ${wrap}.`);
}

/** The refusal of a `Uint8Array` whose bytes are gone: no name is given for bytes nobody can read, and none for empty content in their place. */
const goneBytes = (door: string): TypeError =>
  new TypeError(
    `${door} a Uint8Array whose bytes are gone: its buffer was detached (transferred), or shrank past the view. Bytes that are gone are not empty content; name them before the buffer is transferred or resized.`,
  );

/**
 * The content name of a VALUE: always the name of its canonical text, a string
 * value included (quoted). Bytes of any kind and any realm (a typed array, a
 * `DataView`, an `ArrayBuffer`, a `SharedArrayBuffer`) are refused: they are
 * content, named by {@link contentNameOfBytes}.
 */
export function contentName(kind: ContentKind, value: unknown): string {
  if (!isContentKind(kind)) throw unknownKind('contentName', kind);
  if (binaryKind(value) !== undefined) {
    throw new TypeError(
      `contentName: names a value by its canonical text, and was given ${given(value)}, which is bytes; to name bytes as they are, use contentNameOfBytes with a Uint8Array.`,
    );
  }
  return contentNameOfText(kind, canonicalText(value));
}

/** The content name of a TEXT that is itself the content, as its UTF-8. */
export function contentNameOfText(kind: ContentKind, text: string): string {
  if (!isContentKind(kind)) throw unknownKind('contentNameOfText', kind);
  if (typeof text !== 'string') throw new TypeError(`contentNameOfText: takes the text that is the content, and was given ${given(text)}; to name a value, use contentName; to name bytes, use contentNameOfBytes.`);
  const fold = contentNameFold(kind);
  fold.text(text);
  return fold.name();
}

/** The content name of BYTES that are the content, as they are: a `Uint8Array` of any realm, a Node `Buffer` included. */
export function contentNameOfBytes(kind: ContentKind, bytes: Uint8Array): string {
  if (!isContentKind(kind)) throw unknownKind('contentNameOfBytes', kind);
  const view = asUint8Array(bytes);
  if (view === undefined) throw notBytes('contentNameOfBytes: names', bytes, 'to name a value, use contentName; to name a text, use contentNameOfText');
  if (view === 'gone') throw goneBytes('contentNameOfBytes: was given');
  const fold = contentNameFold(kind);
  fold.bytes(view);
  return fold.name();
}
