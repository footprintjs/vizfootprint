/** Count and optionally retain the body in its declared format. Its HTTP version uses the received bytes. */
import { contentNameFold, contentNameOfBytes } from '../name/index.js';
import { resourceBytes, type ResourceBody } from './resource.js';
import type { ResourceFormat } from './types.js';

export const unitOf = (format: ResourceFormat): string => format === 'bytes' ? 'bytes' : 'UTF-16 units';

export interface BodySink<S> {
  push(chunk: Uint8Array): void;
  size(): number;
  done(): S;
}

interface BodySize {
  readonly size: number;
  bytes(): number;
}

export interface Counted extends BodySize {
  version(): string;
}

export interface Landing extends Counted {
  readonly landed: ResourceBody;
}

function validatorOf(headers: Headers): string | undefined {
  const etag = headers.get('etag');
  if (etag !== null) return 'etag:' + etag.trim();
  const modified = headers.get('last-modified');
  return modified === null ? undefined : 'last-modified:' + modified;
}

/** Name the actual bytes before text decoding can replace an invalid sequence or strip a BOM. */
function versioned<S extends BodySize>(sink: BodySink<S>, headers: Headers, kind: 'data' | 'resource'): BodySink<S & Counted> {
  const validator = validatorOf(headers);
  if (validator !== undefined) {
    return { ...sink, done: () => ({ ...sink.done(), version: () => validator }) };
  }
  const fold = contentNameFold(kind);
  return {
    push(chunk) {
      fold.bytes(chunk);
      sink.push(chunk);
    },
    size: sink.size,
    done: () => ({ ...sink.done(), version: fold.name }),
  };
}

const landingOf = (landed: ResourceBody) => ({ size: landed.body.length, bytes: () => resourceBytes(landed), landed });

function bytesSink(): BodySink<ReturnType<typeof landingOf>> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  return {
    push(chunk) {
      // The transport can refill its view on the next pull. Buffer.slice() would still alias it.
      chunks.push(new Uint8Array(chunk));
      size += chunk.byteLength;
    },
    size: () => size,
    done() {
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

/** Decode progressively, carrying a split character into the next chunk. */
function textSink(): BodySink<ReturnType<typeof landingOf>> {
  const decoder = new TextDecoder();
  const pieces: string[] = [];
  let size = 0;
  return {
    push(chunk) {
      const piece = decoder.decode(chunk, { stream: true });
      pieces.push(piece);
      size += piece.length;
    },
    size: () => size,
    done: () => landingOf({ format: 'text', body: pieces.join('') + decoder.decode() }),
  };
}

export function sinkFor(format: ResourceFormat, headers: Headers, kind: 'data' | 'resource'): BodySink<Landing> {
  return versioned(format === 'bytes' ? bytesSink() : textSink(), headers, kind);
}

/** Keep the transport byte count and the declared size unit, including a decoder's final partial character. */
export function countingSink(format: ResourceFormat, headers: Headers): BodySink<Counted> {
  const decoder = format === 'text' ? new TextDecoder() : undefined;
  let size = 0;
  let bytes = 0;
  return versioned({
    push(chunk) {
      bytes += chunk.byteLength;
      size += decoder === undefined ? chunk.byteLength : decoder.decode(chunk, { stream: true }).length;
    },
    size: () => size,
    done: () => ({ size: size + (decoder?.decode().length ?? 0), bytes: () => bytes }),
  }, headers, 'resource');
}

/** A transport with no byte stream can still return the response bytes in one read. */
export async function readWhole(res: Response, format: ResourceFormat, kind: 'data' | 'resource'): Promise<Landing> {
  const bytes = new Uint8Array(await res.arrayBuffer());
  const landed = format === 'bytes' ? landingOf({ format, body: bytes }) : landingOf({ format, body: new TextDecoder().decode(bytes) });
  const validator = validatorOf(res.headers);
  return { ...landed, version: () => validator ?? contentNameOfBytes(kind, bytes) };
}
