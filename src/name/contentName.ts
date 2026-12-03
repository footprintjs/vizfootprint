/**
 * THE CONTENT NAME — the library's one name for content: `<kind>-sha256:<64
 * lowercase hex>`, the SHA-256 of
 *
 *     the UTF-8 of `vizfootprint:<kind>`, one U+0000 byte, then the content's bytes
 *
 * where the content's bytes are a string's UTF-8 (`./utf8.ts`: a lone surrogate
 * as its own three bytes), a `Uint8Array` as it is, and any other value as the
 * UTF-8 of its canonical text (`./canonical.ts`). The kind in the hashed bytes
 * keeps two kinds of one text apart, as Git hashes `blob <length>\0` before a
 * file; the algorithm in the written name lets the function change again
 * without two meanings for one string, as Subresource Integrity writes
 * `sha256-`. Never truncated.
 *
 * ONE NAME, TWO DOORS: {@link contentName} is {@link contentNameFold} run to the
 * end, so a body folded as it arrives gets the name the whole body would.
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

/**
 * The content name of a string, of bytes, or of any other value (by its
 * canonical text). A value and its canonical text therefore share a name, and
 * so do a string and the bytes that are its UTF-8.
 */
export function contentName(kind: ContentKind, content: unknown): string {
  if (!isContentKind(kind)) throw unknownKind('contentName', kind);
  const fold = contentNameFold(kind);
  if (content instanceof Uint8Array) fold.bytes(content);
  else fold.text(typeof content === 'string' ? content : canonicalText(content));
  return fold.name();
}
