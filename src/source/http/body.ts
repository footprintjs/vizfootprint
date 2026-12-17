import { type Refuse, isOurRefusal } from './request.js';
import {
  tooLargeOnArrival, declaredLength, type DeclaredLength, totalOf,
  type ResourceProgressObserver, tooLargeMidStream, reportProgress,
} from '../progress.js';
import type { FoldTap, FoldAnswer } from '../fold/types.js';
import { type Counted, type BodySink, unitOf } from '../httpBody.js';
import type { ResourceFormat } from '../types.js';

/**
 * WHAT THE ARRIVED BODY SETTLES, for either door: that something came at all
 * (the zero-becomes-absence class, refused by name), that not too much came,
 * and the version — the server's own validator, else a hash of what arrived.
 *
 * `size`/`unit` differ per door because what a door can honestly count differs:
 * a table's body is a string, so the diagnostic quotes UTF-16 units; a resource
 * declared `bytes` counted real bytes. The sentence shape is one.
 */
export function versionOfBody(args: {
  readonly res: Response;
  readonly size: number;
  readonly unit: string;
  readonly version: () => string;
  readonly maxBytes: number;
  readonly refuse: Refuse;
}): string {
  const { res, size, unit, version, maxBytes, refuse } = args;
  // the place answered without data — the zero-becomes-absence class, refused by name
  if (size === 0) throw refuse('unavailable', `unavailable (${String(res.status)} with an empty body)`);
  // THE LAST WORD ON THE CAP, for either strategy: a progressive read stops the
  // transfer at this same threshold in this same unit, so its early refusal only
  // ever spares the wire — the verdict is decided here, once, for both.
  if (size > maxBytes) throw refuse('too-large', tooLargeOnArrival(size, unit, declaredLength(res.headers), maxBytes));
  return version();
}

/**
 * Can this answer's body be read in pieces? Only a WHATWG stream can: a host's
 * own `fetch` may hand back none (`null`) or a stream of another kind (a Node
 * stream), and both are read whole, as every read once was.
 */
export function readableBodyOf(res: Response): ReadableStream<Uint8Array> | undefined {
  const body = res.body as { getReader?: unknown } | null;
  return body !== null && typeof body?.getReader === 'function' ? (body as ReadableStream<Uint8Array>) : undefined;
}

/** One chunk as bytes: a byte view as it is, a raw buffer wrapped — and anything else is not a body this reader can count, so it is refused by name. */
function bytesOfChunk(chunk: unknown, refuse: Refuse): Uint8Array {
  if (chunk instanceof Uint8Array) return chunk;
  if (ArrayBuffer.isView(chunk)) return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength);
  if (chunk instanceof ArrayBuffer) return new Uint8Array(chunk);
  throw refuse('malformed', `malformed — the fetch in use delivered a body chunk that is not bytes (${Object.prototype.toString.call(chunk)}); pass a fetch whose body is a stream of bytes, or one with no stream at all`);
}

/** The folds a read is driving, and where their answers go — ABSENT when the read declared none, which is every read written before folds existed. */
export interface Folding {
  readonly tap: FoldTap;
  answer(answer: FoldAnswer): void;
}

/** Hand over the answers a step made honest, in declaration order. */
const deliver = (folding: Folding, answers: readonly FoldAnswer[]): void => {
  for (const answer of answers) folding.answer(answer);
};

/**
 * The end of a WHOLE body, for the folds: the answers the end makes honest, or
 * the refusal a declared head the body never delivered earns — the one place a
 * resource's BYTES can be `malformed`, and it is the declaration's own doing
 * (`./types.ts` · `SOURCE_REFUSALS`).
 */
function finishFolding(folding: Folding, arrived: number, refuse: Refuse): void {
  const end = folding.tap.end(arrived);
  if ('refused' in end) throw refuse('malformed', end.refused);
  deliver(folding, end.answers);
}

/** The total a report may carry, as a fragment — "unknown total" is the ABSENCE of the key, never a zero (`./progress.ts`). */
export function totalFragmentOf(declared: DeclaredLength): { readonly total?: number } {
  const total = totalOf(declared);
  return total === undefined ? {} : { total };
}

/** Nobody asked to be told — the one observer for both channels, so a door that reports optionally has no arm that reports nothing. */
export const NOTHING_TOLD = (): undefined => undefined;

/** The cap of a body nobody holds. The byte cap is this library's RETENTION budget, so a read that retains nothing has none to spend — one number rather than a second code path. */
export const NO_CAP = Number.POSITIVE_INFINITY;

/**
 * THE PROGRESSIVE READ — and the law it keeps: **bytes may arrive
 * progressively, and a resource is not LANDED until it is whole.**
 *
 * Reports what has arrived as it arrives, asks the cap of what has arrived,
 * honours the caller's signal MID-STREAM (not only before the first byte), and
 * answers a {@link ResourceBody} only when the body ended whole. Every refusal
 * path returns no body at all, so no caller — and no act anywhere above this —
 * can reach a partial one: the accumulated chunks are dropped with this frame.
 *
 * WHERE IT RUNS, and why there is no worker: accumulating bytes is not work — a
 * chunk is pushed onto a list and counted — and a worker would add a transfer
 * of every chunk plus a message hop for every report, while the bytes still
 * have to end up in this heap to be handed to a renderer. The one real cost,
 * decoding text, is done incrementally here, which is precisely what a worker
 * would have been for.
 */
export async function readProgressively<S extends Counted>(args: {
  readonly stream: ReadableStream<Uint8Array>;
  readonly format: ResourceFormat;
  readonly resource: string;
  readonly declared: DeclaredLength;
  /** The host's observer, or `undefined` for a read nobody asked to be told about: it is read and capped the same way, and reports nothing. */
  readonly onProgress: ResourceProgressObserver | undefined;
  readonly signal: AbortSignal | undefined;
  readonly maxBytes: number;
  readonly refuse: Refuse;
  readonly abort: () => void;
  /**
   * WHAT THIS READ DOES WITH THE BYTES, handed in rather than decided here —
   * because that is where residency lives now: a landing sink keeps them
   * ({@link sinkFor}), a counting one does not ({@link countingSink}), and the
   * loop below cannot tell the difference.
   */
  readonly sink: BodySink<S>;
  /** The declared folds, or `undefined` for a read that declared none — which is every read written before folds existed. */
  readonly folding: Folding | undefined;
}): Promise<S> {
  const { stream, format, resource, declared, onProgress, signal, maxBytes, refuse, abort, sink, folding } = args;
  const holdsToTotal = onProgress !== undefined || folding !== undefined;
  const total = totalOf(declared);
  const totalFragment = totalFragmentOf(declared);
  let bytes = 0;
  const reader = stream.getReader();
  try {
    for (;;) {
      const next = await reader.read();
      if (next.done) break;
      // the caller's signal, honoured between chunks: a real fetch errors the
      // reader when the controller aborts, but a host's own stream need not
      if (signal?.aborted) throw refuse('cancelled', 'cancelled — the request was aborted');
      const chunk = bytesOfChunk(next.value, refuse);
      bytes += chunk.byteLength;
      sink.push(chunk);
      // the cap, asked of what has ARRIVED — so a body over it stops here instead of
      // finishing. `versionOfBody` asks the same threshold in the same unit of whatever
      // reaches it, which is why the two strategies cannot disagree on the VERDICT; the
      // count differs, and this sentence says that it stopped so the number is never read
      // as the body's size
      if (sink.size() > maxBytes) throw refuse('too-large', tooLargeMidStream(sink.size(), unitOf(format), declared, maxBytes));
      // AN ANSWER REACHES THE HOST AS SOON AS IT IS COMPUTED — before the report that closes
      // the chunk, because a declared value is what a screen is waiting for and the report is
      // only how far along the wire is
      // A pure fold can retain its input in its state. Its view must survive a transport reusing the next chunk.
      if (folding !== undefined) deliver(folding, folding.tap.push(new Uint8Array(chunk), bytes));
      if (onProgress !== undefined) reportProgress(onProgress, { resource, bytes, ...totalFragment });
    }
    // WHOLE OR NOTHING. A stream that ends CLEANLY short of a total this reader
    // can trust delivered a partial body, and a partial resource is never a
    // shorter answer — so it is refused by name and nothing moves. With no
    // trustworthy total there is nothing to compare and this reader claims
    // nothing: a truncated body then arrives as the transport's own error
    // (chunked framing, the runtime's own check), which is `disconnected` too.
    //
    // ASKED ONLY OF A READ THAT IS TOLD OR FOLDED, which is where this rule has always
    // lived. A plain read (a table, a resource nobody observes) leaves a short body to
    // the transport, as it did when it called `res.text()`: a real fetch already errors
    // a body cut short against its framing, and this reader's idea of the total can be
    // wrong where the transport's is not — a browser hides `content-encoding` on a
    // cross-origin answer, so a compressed length reads as a trusted one and every
    // small or incompressible gzipped file would be refused as short.
    if (holdsToTotal && total !== undefined && bytes < total) {
      throw refuse('disconnected', `disconnected — the body ended after ${String(bytes)} bytes of the ${String(total)} the server declared; a resource is not landed until it is whole, so nothing moved`);
    }
    // AFTER the law above, never before it: a `whole` fold's answer is honest only over a
    // body that arrived, and a declared head the body never delivered is refused here
    if (folding !== undefined) finishFolding(folding, bytes, refuse);
    return sink.done();
  } catch (e) {
    // OUR refusal means the transfer is still alive and we chose to stop: cut it
    // off, or a 169 MB body keeps arriving for a read nobody will be answered.
    // A transport fault has already ended it, and aborting there would rename it.
    if (isOurRefusal(e)) {
      abort();
      // …and a host's own stream need not listen to that abort: tell the stream itself
      // (a host's reader may have no `cancel` at all, or one that throws: neither may replace the refusal)
      try {
        void Promise.resolve(reader.cancel()).catch(() => undefined);
      } catch {
        // nothing to cancel with
      }
    }
    throw e;
  }
}

/**
 * The folds over a body the transport handed back WHOLE — the one chunk it is.
 *
 * It drives the same tap, the same sink and the same delivery as the
 * progressive read, so a head fold still sees one contiguous head and a
 * declared head the body could not satisfy is still refused; what it cannot do
 * is stream anything through, which is a fact about the transport and not about
 * the declarations.
 */
export async function foldWhole<S extends Counted>(args: {
  readonly res: Response;
  readonly resource: string;
  readonly declared: DeclaredLength;
  readonly sink: BodySink<S>;
  readonly folding: Folding;
  readonly onProgress: ResourceProgressObserver;
  readonly refuse: Refuse;
}): Promise<S> {
  const chunk = new Uint8Array(await args.res.arrayBuffer());
  args.sink.push(chunk);
  deliver(args.folding, args.folding.tap.push(chunk, chunk.byteLength));
  finishFolding(args.folding, chunk.byteLength, args.refuse);
  // the one report it can honestly make: the arrival, made once the bytes are here
  reportProgress(args.onProgress, { resource: args.resource, bytes: chunk.byteLength, ...totalFragmentOf(args.declared) });
  return args.sink.done();
}
