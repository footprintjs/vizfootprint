/**
 * TEXT TO BYTES, folded: a string's UTF-8 bytes, pushed to a sink in chunks as
 * the pieces of the text arrive, so a text body is never copied whole.
 *
 * The shared rule: a well-formed string gives exactly its UTF-8 (what
 * `TextEncoder` gives). A LONE surrogate, which UTF-8 cannot carry, is written
 * as the three bytes its code unit would take in the same pattern (the form
 * known as WTF-8), never as U+FFFD: `TextEncoder` writes U+FFFD for every lone
 * surrogate, so two different strings would give one byte sequence. With this
 * rule no two strings give the same bytes.
 *
 * A surrogate pair split across two pieces is joined: the high half waits for
 * the next piece, so any chunking of a text gives the bytes of the whole.
 */

/** Bytes gathered before they go to the sink; four spare so one code point never overflows. */
const CHUNK = 16384;

/**
 * ONE buffer for every fold. Safe because a call to `text` or `end` hands
 * everything it gathered to the sink before it returns (a waiting high half is
 * kept in the fold, never here), and the sink is called synchronously; so no
 * two folds ever have bytes in it at once, and a fold needs no buffer of its own.
 */
const out = new Uint8Array(CHUNK + 4);

/** A text being encoded: push pieces in order, then end it once. */
export interface Utf8Fold {
  /** A piece of the text, in arrival order. */
  text(piece: string): void;
  /** Write a high surrogate still waiting for its pair, as the lone surrogate it is. */
  end(): void;
}

/** Encode text pieces as they arrive, handing each full chunk of bytes to `sink` (a view, valid only during the call). */
export function utf8Fold(sink: (bytes: Uint8Array) => void): Utf8Fold {
  let at = 0;
  // a high surrogate at the end of the last piece, waiting for its low half; -1 when none
  let pending = -1;

  const flush = (): void => {
    const gathered = at;
    at = 0;
    if (gathered > 0) sink(out.subarray(0, gathered));
  };
  const three = (unit: number): void => {
    out[at++] = 0xe0 | (unit >> 12);
    out[at++] = 0x80 | ((unit >> 6) & 0x3f);
    out[at++] = 0x80 | (unit & 0x3f);
  };
  const four = (high: number, low: number): void => {
    const point = 0x10000 + ((high - 0xd800) << 10) + (low - 0xdc00);
    out[at++] = 0xf0 | (point >> 18);
    out[at++] = 0x80 | ((point >> 12) & 0x3f);
    out[at++] = 0x80 | ((point >> 6) & 0x3f);
    out[at++] = 0x80 | (point & 0x3f);
  };
  const isLow = (unit: number): boolean => unit >= 0xdc00 && unit <= 0xdfff;

  const text = (piece: string): void => {
    const n = piece.length;
    let i = 0;
    if (pending !== -1 && n > 0) {
      const first = piece.charCodeAt(0);
      if (isLow(first)) {
        four(pending, first);
        i = 1;
      } else three(pending);
      pending = -1;
    }
    for (; i < n; i++) {
      if (at >= CHUNK) flush();
      const unit = piece.charCodeAt(i);
      if (unit < 0x80) {
        out[at++] = unit;
      } else if (unit < 0x800) {
        out[at++] = 0xc0 | (unit >> 6);
        out[at++] = 0x80 | (unit & 0x3f);
      } else if (unit >= 0xd800 && unit <= 0xdbff) {
        if (i + 1 === n) {
          pending = unit;
        } else {
          const next = piece.charCodeAt(i + 1);
          if (isLow(next)) {
            four(unit, next);
            i++;
          } else three(unit);
        }
      } else three(unit);
    }
    flush();
  };

  const end = (): void => {
    if (pending === -1) return;
    three(pending);
    pending = -1;
    flush();
  };

  return { text, end };
}
