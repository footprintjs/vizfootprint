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
 *  - {@link contentNameOfBytes}: BYTES that are the content, as they are.
 *
 * THE LAWS: `contentName(k, v) === contentNameOfText(k, canonicalText(v))`; a
 * text and the bytes of its UTF-8 have one name; and the two content doors are
 * {@link contentNameFold} run to the end, so a body folded as it arrives gets
 * the name the whole body would.
 */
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
      if (!(chunk instanceof Uint8Array)) throw new TypeError(`contentNameFold: bytes() takes a Uint8Array, and was given ${chunk === null ? 'null' : `a value of type ${typeof chunk}`}; pass text to text().`);
      encoder.end();
      digest.bytes(chunk);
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

/** Is this bytes, of any view, or a raw buffer? The value door refuses them all. */
const isBinary = (value: unknown): boolean => ArrayBuffer.isView(value) || value instanceof ArrayBuffer;

/** Describe a value a door refuses, in the words of a sentence. */
const given = (value: unknown): string => {
  if (value === null) return 'null';
  if (!isBinary(value)) return `a value of type ${typeof value}`;
  const tag = Object.prototype.toString.call(value).slice('[object '.length, -1);
  // the article goes by sound: an ArrayBuffer, a Uint8Array
  return `${/^[AEIO]/.test(tag) ? 'an' : 'a'} ${tag}`;
};

/**
 * The content name of a VALUE: always the name of its canonical text, a string
 * value included (quoted). Bytes, a typed array or a buffer are refused: they
 * are content, named by {@link contentNameOfBytes}.
 */
export function contentName(kind: ContentKind, value: unknown): string {
  if (!isContentKind(kind)) throw unknownKind('contentName', kind);
  if (isBinary(value)) {
    throw new TypeError(
      `contentName: names a value by its canonical text, and was given ${given(value)}; to name bytes as they are, use contentNameOfBytes (a Uint8Array).`,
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

/** The content name of BYTES that are the content, as they are. */
export function contentNameOfBytes(kind: ContentKind, bytes: Uint8Array): string {
  if (!isContentKind(kind)) throw unknownKind('contentNameOfBytes', kind);
  if (!(bytes instanceof Uint8Array)) throw new TypeError(`contentNameOfBytes: takes a Uint8Array, and was given ${given(bytes)}; to name a value, use contentName; to name a text, use contentNameOfText.`);
  const fold = contentNameFold(kind);
  fold.bytes(bytes);
  return fold.name();
}
