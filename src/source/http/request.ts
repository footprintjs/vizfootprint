import {
  type SourceRefusalReason, isSourceRefusal, isResourceRefusal, type SourceFormat,
  type SnapshotOptions, type SourceUnchanged,
} from '../types.js';
import { isEarlierSourceVersion } from '../../earlier/index.js';
import { declaredLength } from '../progress.js';

export interface HttpSourceOptions {
  /** The fetch to use (a host may pass a wrapped one); default = the global fetch, read at call time. */
  readonly fetch?: typeof fetch;
  /** No answer — headers AND body — within this many ms is a `timeout` refusal. Default 10 000. */
  readonly timeoutMs?: number;
  /** Headers sent with every request (an Accept, an Authorization the host owns). */
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * A body beyond this size (bytes for a `bytes` landing, UTF-16 units for text) is a `too-large` refusal — by Content-Length before any byte is read
   * (the one guard that costs nothing, and the only one a declaration of OTHER bytes can honestly serve:
   * see `./progress.ts`), and then by what actually arrived, in the unit the landing is judged in. That
   * second guard is asked chunk by chunk as the body arrives, for a table and for a resource, with an
   * observer or without: a body over the cap is cut off where it crosses and the transfer is aborted.
   * ONE EXCEPTION: a `fetch` whose response has no stream this reader can read in pieces (`res.body` is
   * `null`, or is not a WHATWG stream — a Node stream, say) can only be read whole, so there the cap is checked after the body is in memory. Default 64 MiB.
   */
  readonly maxBytes?: number;
}

/** How a door names its own refusals: the reason from the closed vocabulary, one sentence, already prefixed with what was asked for. */
export type Refuse = (reason: SourceRefusalReason, detail: string) => Error;

/** Either door's own refusal on its way back out of the request — never re-diagnosed as a network fault. */
export const isOurRefusal = (e: unknown): boolean => isSourceRefusal(e) || isResourceRefusal(e);

/**
 * The validator to send back: the entity-tag exactly as received (RFC 9110 §13.1.2 —
 * If-None-Match compares weakly, so a weak `W/"x"` goes back weak; the version keeps
 * the quotes and the marker, so a CDN that flips weakness yields a different version,
 * which is the honest answer, not a spurious "unchanged").
 */
function etagHeader(stored: string): string {
  return stored;
}

/**
 * The content types that are a DOCUMENT — a page a browser renders, not a table.
 * Two spellings of the one thing, compared by ESSENCE: `text/html; charset=utf-8`
 * is `text/html`, because a parameter says how the page is encoded and never what
 * it is.
 */
const DOCUMENT_TYPES: readonly string[] = ['text/html', 'application/xhtml+xml'];

/**
 * …and the declared formats a document CONTRADICTS.
 *
 * WHY `rows` is not one: `snapshot`'s own `rows` arm already refuses an HTML body
 * by name ("format rows needs a JSON list of row objects, and the body is not
 * JSON"), so this guard would only change which of two refusals a caller reads.
 * `csv` has no such backstop at all — a document parses into a one-column table —
 * and `json` has one whose sentence never says what the server answered.
 */
const DOCUMENT_CONTRADICTS: readonly SourceFormat[] = ['csv', 'json'];

/** The essence of a content type: the media type alone, without its parameters. */
const essenceOf = (contentType: string): string => contentType.split(';')[0]!.trim().toLowerCase();

/**
 * GUARD 1 — THE CARRIER JUDGES WHAT THE SERVER SAID. The sentence for a document
 * answered where a table was declared, or `undefined` when there is nothing to
 * refuse.
 *
 * NARROW ON PURPOSE: a server may legitimately serve CSV as `text/csv`,
 * `text/plain` or `application/octet-stream`, and many serve no content type at
 * all — so this refuses a CONTRADICTION (the server named a document) and never a
 * non-match. Refuse on evidence, never on ignorance: a missing header is
 * ignorance, and a table is not refused for it.
 *
 * WHY the header is quoted AS RECEIVED while the comparison drops its
 * parameters: the essence is what decides, and the whole string is what the
 * reader has to go and look at.
 */
export function documentForATable(contentType: string | null, format: SourceFormat): string | undefined {
  if (contentType === null || !DOCUMENT_CONTRADICTS.includes(format)) return undefined;
  if (!DOCUMENT_TYPES.includes(essenceOf(contentType))) return undefined;
  return `the server answered content-type "${contentType}" for a source declared ${format} — a document is never a table by accident; point \`at\` at the data route, or find out why this one answers a page (an error page, an SPA's index.html)`;
}

/** Release a body we will not read. Cleanup never changes the diagnosis: a cancel that rejects is swallowed. */
async function drain(res: Response): Promise<void> {
  try {
    await res.body?.cancel();
  } catch {
    /* v8 ignore next -- undici's cancel does not reject; the guard exists for hosts whose fetch does */
  }
}

/** A conditional read: the version the caller holds becomes the validator the server understands. */
function conditionalOf(since: string | undefined): Record<string, string> {
  if (since === undefined) return {};
  if (since.startsWith('etag:')) return { 'if-none-match': etagHeader(since.slice('etag:'.length)) };
  if (since.startsWith('last-modified:')) return { 'if-modified-since': since.slice('last-modified:'.length) };
  return {};
}

/**
 * THE ONE REQUEST BOTH DOORS MAKE: the conditional fetch, the body read, and
 * every way either can fail named from the closed vocabulary. Answers the
 * response beside the body the caller asked for, or `{ unchanged }` when the
 * server said the held version still holds.
 *
 * `readBody` runs INSIDE the same try/finally as the fetch, which is the whole
 * reason it is a callback rather than the caller's next line: the timeout and
 * the caller's signal cover the whole answer — headers AND body — so a
 * connection that dies mid-body is `disconnected` and not an unhandled reject.
 * `beforeBody` is the last thing the HEADERS may refuse (guard 1 for a table;
 * nothing for a resource) and runs before a byte of the body is read.
 *
 * `readBody` is handed `abort` as well as the response: a reader that refuses a
 * body it is still receiving (a progressive read over the cap, a cancelled one)
 * must be able to CUT THE TRANSFER OFF, and the request's own controller is the
 * only thing that can. It is never called for an error that is not our own
 * refusal — the diagnosis below reads that controller, so aborting on a
 * transport fault would rename `disconnected` as `timeout`.
 */
interface FetchArgs<T> {
  readonly at: string;
  readonly options: HttpSourceOptions;
  readonly timeoutMs: number;
  readonly maxBytes: number;
  readonly opts: SnapshotOptions | undefined;
  readonly refuse: Refuse;
  readonly beforeBody: (res: Response) => string | undefined;
  readonly readBody: (res: Response, abort: () => void) => Promise<T>;
}

/** What the answer is, per caller: a read that holds NO version cannot be told `unchanged` — there is nothing for a server to compare — so the narrow signature says so and no caller guards against an answer it cannot receive. The same two-signature shape `ResourceHandle.snapshot` uses, for the same reason (`./types.ts`). */
export async function fetchAnswer<T>(args: FetchArgs<T> & { readonly opts: (SnapshotOptions & { readonly sinceVersion?: undefined }) | undefined }): Promise<{ readonly res: Response; readonly body: T }>;
export async function fetchAnswer<T>(args: FetchArgs<T>): Promise<{ readonly res: Response; readonly body: T } | SourceUnchanged>;
export async function fetchAnswer<T>(args: FetchArgs<T>): Promise<{ readonly res: Response; readonly body: T } | SourceUnchanged> {
  const { at, options, timeoutMs, maxBytes, opts, refuse, beforeBody, readBody } = args;
  // a missing runtime fetch is a missing carrier, not a network fault
  const doFetch = options.fetch ?? globalThis.fetch;
  if (typeof doFetch !== 'function') throw refuse('no-adapter', 'no-adapter — this runtime has no fetch; pass one in httpSource({ fetch })');
  if (opts?.signal?.aborted) throw refuse('cancelled', 'cancelled — the request was aborted before it started');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = (): void => controller.abort();
  opts?.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    // the whole answer — headers and body — sits under the timeout and the caller's signal
    const since = opts?.sinceVersion;
    const res = await doFetch(at, { headers: { ...(options.headers ?? {}), ...conditionalOf(since) }, signal: controller.signal });
    if (res.status === 304 && since !== undefined) {
      await drain(res);
      if (isEarlierSourceVersion(since)) throw refuse('unavailable', 'the server returned 304 for a version named with the 3.x check; comparison not judged — request the full body');
      return { unchanged: true, version: since };
    }
    if (res.status === 401 || res.status === 403) {
      await drain(res);
      throw refuse('unauthorized', `unauthorized (${String(res.status)})`);
    }
    if (!res.ok) {
      await drain(res);
      throw refuse('unavailable', `unavailable (${String(res.status)})`);
    }
    // THE ONE REAL GUARD BEFORE THE BYTES MOVE, and it stays as it was for a
    // declaration this reader cannot fully trust (`./progress.ts` — a gzipped
    // body's declaration counts compressed bytes): over the cap COMPRESSED is
    // over the cap decoded too, so refusing on it can only ever be right. What
    // such a declaration cannot do is ADMIT a body safely, which is why the cap
    // is asked again of what arrives — chunk by chunk on a progressive read.
    const declared = declaredLength(res.headers);
    if (declared.kind !== 'none' && declared.bytes > maxBytes) {
      await drain(res);
      throw refuse('too-large', `too-large — the server declares ${String(declared.bytes)} bytes, the cap is ${String(maxBytes)}`);
    }
    // the last thing the HEADERS can settle, before a byte of the body is read
    const refusedByHeaders = beforeBody(res);
    if (refusedByHeaders !== undefined) {
      await drain(res);
      throw refuse('malformed', refusedByHeaders);
    }
    return { res, body: await readBody(res, () => controller.abort()) };
  } catch (e) {
    if (isOurRefusal(e)) throw e;
    if (opts?.signal?.aborted) throw refuse('cancelled', 'cancelled — the request was aborted');
    if (controller.signal.aborted) throw refuse('timeout', `timeout — no answer within ${String(timeoutMs)} ms`);
    throw refuse('disconnected', `disconnected — ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
    opts?.signal?.removeEventListener('abort', onAbort);
  }
}
