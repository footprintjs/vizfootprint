import { fnv1aFold } from './hash.js';
import { resourceBytes, resourceHash, type ResourceBody } from './resource.js';
import type { ResourceFormat } from './types.js';

/**
 * The unit the CAP is judged in, per landing — real bytes for `bytes`, UTF-16
 * units for `text` (the same diagnostic the table door quotes, for the same
 * reason). One owner, because two readers ask it: the whole-body read's
 * {@link versionOfBody} and the progressive read's own early check.
 */
export const unitOf = (format: ResourceFormat): string => (format === 'bytes' ? 'bytes' : 'UTF-16 units');

/** THE READ THIS CARRIER ALWAYS MADE: the whole body in one act, and `res.body` never touched. */
export const readWhole = async (res: Response, format: ResourceFormat): Promise<Landing> =>
  landingOf(format === 'bytes' ? { format: 'bytes', body: new Uint8Array(await res.arrayBuffer()) } : { format: 'text', body: await res.text() });

/**
 * A body accumulating chunk by chunk, in the two shapes a declaration can ask
 * for. `size` is what has landed in the unit the CAP is judged in
 * ({@link unitOf}) — which is not the byte count a progress report carries, and
 * deliberately so: one number answers "how far along is the transfer", the other
 * answers "is this body too big for the declared cap", and a text body makes
 * them different numbers.
 */
export interface BodySink<S extends Counted> {
  push(chunk: Uint8Array): void;
  size(): number;
  done(): S;
}

/**
 * What a sink hands back when the body ended: the counts a read is judged by
 * and the identity it can vouch for — and NOT a body, because a sink that
 * retained nothing has none to give (residency is derived: `./fold/README.md`).
 *
 * Both counts are ASKED rather than carried, so a read that does not need one
 * never pays for it: `bytes` is a UTF-8 count over a text body, and `hash` is
 * the fallback a server that vouches for nothing forces — computed after the
 * bytes moved, which is why the conditional read saves the decode.
 */
export interface Counted {
  /** What landed, in the unit the CAP is judged in ({@link unitOf}). */
  readonly size: number;
  /** How many real bytes went past. */
  bytes(): number;
  /** The content hash, the one way this sink can take it. */
  hash(): string;
}

/** …and what a sink that RETAINED the body hands back: the same, plus the body. */
export interface Landing extends Counted {
  readonly landed: ResourceBody;
}

/** A body that is kept, with the two counts and the hash taken from it — the one place a landing's numbers are spelled. */
const landingOf = (landed: ResourceBody): Landing => ({ size: landed.body.length, bytes: () => resourceBytes(landed), hash: () => resourceHash(landed), landed });

/** Bytes: the chunks kept as they came, joined once at the end — the one copy a `Uint8Array` landing needs. */
function bytesSink(): BodySink<Landing> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  return {
    push: (chunk) => {
      chunks.push(chunk);
      size += chunk.byteLength;
    },
    size: () => size,
    done: () => {
      const body = new Uint8Array(size);
      let at = 0;
      for (const chunk of chunks) {
        body.set(chunk, at);
        at += chunk.byteLength;
      }
      return landingOf({ format: 'bytes', body });
    },
  };
}

/**
 * Text: decoded AS IT ARRIVES, which is the half of this that keeps a frame
 * free — a 169 MB `res.text()` is one uninterruptible decode, and a 64 KiB
 * chunk's is microseconds.
 *
 * `new TextDecoder()` is exactly what `Response.text()` does (UTF-8, and the
 * default `ignoreBOM: false` strips a leading BOM), so the two strategies land
 * the same string; `{ stream: true }` is what carries a multi-byte character
 * split across a chunk boundary, and the final flush is what closes a truncated
 * one.
 */
export function textSink(): BodySink<Landing> {
  const decoder = new TextDecoder();
  const pieces: string[] = [];
  let size = 0;
  return {
    push: (chunk) => {
      const piece = decoder.decode(chunk, { stream: true });
      pieces.push(piece);
      size += piece.length;
    },
    size: () => size,
    done: () => landingOf({ format: 'text', body: pieces.join('') + decoder.decode() }),
  };
}

/** The sink a LANDING needs, per format — the pair chosen in one place, so the two readers that land bytes cannot choose differently. */
export const sinkFor = (format: ResourceFormat): BodySink<Landing> => (format === 'bytes' ? bytesSink() : textSink());

/**
 * THE SINK THAT RETAINS NOTHING — the derived-residency half of this carrier,
 * and the whole memory argument in one function.
 *
 * It counts what goes past and folds the hash as it goes (`./hash.ts` ·
 * `fnv1aFold`: the whole-body hash IS this fold run to the end), so a 169 MB
 * body nobody declared they need whole still lands an honest version, an
 * honest size and a byte-identical digest — and never a 169 MB buffer. A text
 * body is still DECODED chunk by chunk, because the unit its cap and its hash
 * are judged in is UTF-16 units of the decoded string; the pieces are counted
 * and dropped rather than joined.
 */
export function countingSink(format: ResourceFormat): BodySink<Counted> {
  const hash = fnv1aFold();
  const decoder = format === 'text' ? new TextDecoder() : undefined;
  let size = 0;
  let bytes = 0;
  return {
    push: (chunk) => {
      bytes += chunk.byteLength;
      if (decoder === undefined) {
        hash.bytes(chunk);
        size += chunk.byteLength;
        return;
      }
      const piece = decoder.decode(chunk, { stream: true });
      hash.text(piece);
      size += piece.length;
    },
    size: () => size,
    done: () => {
      // the flush that closes a multi-byte character cut by the last chunk — '' for a byte body
      const tail = decoder?.decode() ?? '';
      hash.text(tail);
      return { size: size + tail.length, bytes: () => bytes, hash: () => hash.digest() };
    },
  };
}
