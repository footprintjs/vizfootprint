/**
 * The http carrier — a URL fetched by THIS process (browser or node). It sits
 * ON the barrel, unlike the file carrier: this module imports no runtime and
 * reads the global `fetch` at CALL time, so a build that never calls it never
 * pays for it (PACKAGING.md Law 3 — a subpath is for a symbol whose PRESENCE
 * changes what the barrel costs). The
 * version is what the server vouches for (an ETag exactly as sent, weak marker
 * and quotes included, else Last-Modified), else a hash of the bytes.
 *
 * IT ALSO JUDGES WHAT THE SERVER SAID: a response whose content type is an HTML
 * document, answered for a source declared as a table, is `malformed` before a
 * row exists ({@link documentForATable}) — guard 1 of "a document is never a
 * table by accident" (./README.md). Every way a request can fail has a name from the
 * closed vocabulary: cancelled (the caller's signal), timeout (no answer in
 * time), disconnected (no connection), unauthorized (401/403), unavailable
 * (any other non-2xx, or a 2xx with an empty body), too-large (over the byte
 * cap), malformed (the locator or the payload).
 *
 * TWO DOORS, ONE REQUEST. A table asks for rows and a RESOURCE asks for bytes
 * (`openResource`), and the request itself — the conditional headers, the
 * timeout over headers AND body, every named failure — is written ONCE
 * ({@link fetchAnswer}), with each door supplying only the two things that
 * differ: how the body is READ, and what the HEADERS alone may still refuse.
 * For a resource that second thing is NOTHING, and that is the honest answer:
 * guard 1 refuses a content type that CONTRADICTS a declared format, and no
 * content type contradicts a declaration that asks for bytes.
 *
 * AND A RESOURCE'S BYTES MAY ARRIVE PROGRESSIVELY. A resource read that carries
 * an `onProgress` observer is read through the response's own stream
 * ({@link readProgressively}) — chunk by chunk, on THIS thread: reported as it
 * arrives, capped as it arrives, cut off mid-stream when the caller's signal
 * says so, and **landed only when it is whole**. A read that carries no
 * observer is read the same way and reports nothing — and so is a TABLE's
 * body: the size cap is asked of what has arrived, chunk by chunk, so a body
 * over it is cut off where it crosses. Both used to read the whole body first
 * (`res.text()` / `res.arrayBuffer()`) and compare its size afterwards, which
 * let a server that declared no length (or a false one, under a fetch that does
 * not hold a body to its declared length) fill the host's memory
 * before anything refused it. The whole read ({@link readWhole}) is left for
 * one case only: a response with no WHATWG stream to read (a host's own `fetch`
 * that hands back `null` or a stream of another kind),
 * which cannot be read in pieces at all. There the cap is still checked, after
 * the fact, and that limit is stated in the README.
 *
 * AND A COMPUTATION MAY ATTACH TO THEM WITHOUT LANDING THEM. The resource
 * handle's second door (`./types.ts` · `ResourceHandle.fold`) runs declared
 * folds over that same stream — `head`, `incremental`, `whole`
 * (`./fold/README.md`) — and asks the declarations the one question a host
 * never answers: must these bytes be HELD? With a `whole` fold they land
 * exactly as `snapshot` lands them. With none, the body goes through
 * {@link countingSink} and never becomes a buffer, so its SIZE stops being a
 * limit: the cap of a body nobody holds is {@link NO_CAP}.
 */
import { type HttpSourceOptions, type Refuse, fetchAnswer, documentForATable } from './http/request.js';
import {
  type SourceAdapter, type SourceDecl, SourceRefusal, type SourceSnapshot,
  type SourceUnchanged, type ResourceDecl, ResourceRefusal, type ResourceSnapshotOptions,
  type ResourceSnapshot, type ResourceFoldOptions, type ResourceFoldResult,
} from './types.js';
import {
  readableBodyOf, readProgressively, versionOfBody, totalFragmentOf, NOTHING_TOLD,
  type Folding, NO_CAP, foldWhole,
} from './http/body.js';
import { readWhole, sinkFor, type Landing, unitOf, type Counted, type BodySink, countingSink } from './httpBody.js';
import { declaredLength, reportProgress } from './progress.js';
import { decodeRows } from './decode.js';
import { resourceWhere, resourceSnapshotOf } from './resource.js';
import type { DeclaredFold } from './fold/types.js';
import { declareFolds, residencyOf } from './fold/declare.js';
import { reportAnswer } from './fold/run.js';
export type { HttpSourceOptions } from './http/request.js';

export function httpSource(options: HttpSourceOptions = {}): SourceAdapter {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const maxBytes = options.maxBytes ?? 64 * 1024 * 1024;
  return {
    via: 'http',
    async open(decl: SourceDecl, { table }) {
      const at = decl.at;
      if (typeof at !== 'string' || !/^https?:\/\//.test(at)) throw new SourceRefusal('malformed', `table "${table}" http source: \`at\` must be an http(s) URL`, table, 'http');
      const where = `table "${table}" http source ${at}`;
      const refuse: Refuse = (reason, detail) => new SourceRefusal(reason, `${where}: ${detail}`, table, 'http');
      return {
        capabilities: { live: false, pushdown: false },
        snapshot: async (opts): Promise<SourceSnapshot | SourceUnchanged> => {
          const answer = await fetchAnswer({
            at,
            options,
            timeoutMs,
            maxBytes,
            opts,
            refuse,
            // guard 1: a document answered where a table was declared is refused before the body is read
            beforeBody: (res) => documentForATable(res.headers.get('content-type'), decl.format),
            // THE CAP IS ASKED AS THE BODY ARRIVES. This door used to call `res.text()` and
            // compare the length afterwards, so a server that declared no length (or a false
            // one) had its whole body decoded into memory before anything refused it.
            readBody: async (res, abort) => {
              // a response with no readable stream cannot be read in pieces: see `readWhole`
              const stream = readableBodyOf(res);
              if (stream === undefined) return readWhole(res, 'text', 'data');
              return readProgressively({ stream, format: 'text', resource: table, declared: declaredLength(res.headers), onProgress: undefined, signal: opts?.signal, maxBytes, refuse, abort, sink: sinkFor('text', res.headers, 'data'), folding: undefined });
            },
          });
          if ('unchanged' in answer) return answer;
          const text = answer.body.landed.body as string;
          const version = versionOfBody({ res: answer.res, size: text.length, unit: 'UTF-16 units', version: answer.body.version, maxBytes, refuse });
          // a server that vouches for nothing: the hash decides the conditional read after the read (the bytes moved, the decode is saved)
          if (opts?.sinceVersion !== undefined && opts.sinceVersion === version) return { unchanged: true, version };
          let payload: unknown = text;
          if (decl.format === 'rows') {
            try {
              payload = JSON.parse(text);
            } catch {
              throw refuse('malformed', 'format rows needs a JSON list of row objects, and the body is not JSON');
            }
          }
          const rows = decodeRows(decl.format, payload, decl.options);
          if ('rejected' in rows) throw refuse('malformed', rows.rejected);
          return { rows, version, retrievedAt: new Date().toISOString() };
        },
        close: async () => {},
      };
    },
    async openResource(decl: ResourceDecl, { resource }) {
      const locator = decl.at;
      if (typeof locator !== 'string' || !/^https?:\/\//.test(locator)) throw new ResourceRefusal('malformed', `${resourceWhere(resource, 'http')}: \`at\` must be an http(s) URL`, resource, 'http');
      // named once, here, with the refusal already thrown: a HOISTED `snapshot` below cannot carry
      // the narrowing (it could be called before the guard ran), so the narrow type is the declaration's
      const at: string = locator;
      const where = resourceWhere(resource, 'http', at);
      const refuse: Refuse = (reason, detail) => new ResourceRefusal(reason, `${where}: ${detail}`, resource, 'http');
      // the two signatures are `ResourceHandle.snapshot`'s own (`./types.js`): only a CONDITIONAL read may answer `unchanged`
      async function snapshot(opts?: ResourceSnapshotOptions & { readonly sinceVersion?: undefined }): Promise<ResourceSnapshot>;
      async function snapshot(opts: ResourceSnapshotOptions & { readonly sinceVersion: string }): Promise<ResourceSnapshot | SourceUnchanged>;
      async function snapshot(opts?: ResourceSnapshotOptions): Promise<ResourceSnapshot | SourceUnchanged> {
        const answer = await fetchAnswer<Landing>({
          at,
          options,
          timeoutMs,
          maxBytes,
          opts,
          refuse,
          // NOTHING the headers can refuse here: guard 1 refuses a content type that
          // CONTRADICTS a declared format, and a declaration that asks for bytes is
          // contradicted by none — a structure file served as text/html is still those bytes
          beforeBody: () => undefined,
          readBody: async (res, abort) => {
            const onProgress = opts?.onProgress;
            const declared = declaredLength(res.headers);
            const stream = readableBodyOf(res);
            if (stream === undefined) {
              // A response with no readable stream — a host's own `fetch`, a runtime
              // without them. It cannot be read in pieces, so it cannot be capped or
              // reported as it arrives; the one report it CAN honestly make is the
              // arrival, made once the bytes are here.
              const whole = await readWhole(res, decl.format, 'resource');
              if (onProgress !== undefined) reportProgress(onProgress, { resource, bytes: whole.bytes(), ...totalFragmentOf(declared) });
              return whole;
            }
            // observer or none, the body is read through its stream: capped as it arrives
            return readProgressively({ stream, format: decl.format, resource, declared, onProgress, signal: opts?.signal, maxBytes, refuse, abort, sink: sinkFor(decl.format, res.headers, 'resource'), folding: undefined });
          },
        });
        if ('unchanged' in answer) return answer;
        const sunk = answer.body;
        // `bytes` counts real bytes; `text` counts UTF-16 units, the same diagnostic the
        // table door quotes for the same reason (the one real cap is Content-Length, before the read)
        const version = versionOfBody({ res: answer.res, size: sunk.size, unit: unitOf(sunk.landed.format), version: sunk.version, maxBytes, refuse });
        if (opts?.sinceVersion !== undefined && opts.sinceVersion === version) return { unchanged: true, version };
        // …and no decode: there are no columns to judge, so the bytes land as they arrived
        return resourceSnapshotOf(sunk.landed, version, new Date().toISOString());
      }

      /**
       * THE SECOND DOOR — declared computations over the same stream, and
       * RESIDENCY DERIVED from where they attached rather than asked for.
       *
       * Everything the progressive read does still happens: the report, the
       * caller's signal honoured mid-stream, whole-or-nothing. What the
       * declarations change is what the bytes are FOR — and, when none of them
       * attached at `whole`, whether they are kept at all.
       */
      async function fold(folds: readonly DeclaredFold[], opts: ResourceFoldOptions = {}): Promise<ResourceFoldResult> {
        // judged BEFORE a byte moves: a declaration that is not one is the author's mistake, not the server's
        const declared = declareFolds(resource, folds);
        if ('rejected' in declared) throw refuse('malformed', declared.rejected);
        const residency = residencyOf(folds);
        const onProgress = opts.onProgress ?? NOTHING_TOLD;
        const onFoldValue = opts.onFoldValue ?? NOTHING_TOLD;
        // the RESULT carries every answer whatever the host's observer does with it, including throw
        const answers: Record<string, unknown> = {};
        const folding: Folding = {
          tap: declared.tap,
          answer: (answer) => {
            answers[answer.fold] = answer.value;
            reportAnswer(onFoldValue, answer);
          },
        };
        // …and the cap goes with the retention it was a budget for
        const cap = residency === 'retained' ? maxBytes : NO_CAP;
        const answer = await fetchAnswer<Landing | Counted>({
          at,
          options,
          timeoutMs,
          maxBytes: cap,
          opts,
          refuse,
          beforeBody: () => undefined,
          readBody: async (res, abort) => {
            const sink: BodySink<Landing | Counted> = residency === 'retained' ? sinkFor(decl.format, res.headers, 'resource') : countingSink(decl.format, res.headers);
            const length = declaredLength(res.headers);
            // A response with no readable stream cannot be folded THROUGH: this transport
            // hands back a whole body, so the folds see it as the one chunk it is — the same
            // answers, and the memory the declarations hoped to save is the transport's to give.
            const stream = readableBodyOf(res);
            if (stream === undefined) return foldWhole({ res, resource, declared: length, sink, folding, onProgress, refuse });
            return readProgressively({ stream, format: decl.format, resource, declared: length, onProgress, signal: opts.signal, maxBytes: cap, refuse, abort, sink, folding });
          },
        });
        const sunk = answer.body;
        const version = versionOfBody({ res: answer.res, size: sunk.size, unit: unitOf(decl.format), version: sunk.version, maxBytes: cap, refuse });
        const retrievedAt = new Date().toISOString();
        // the body rides the answer EXACTLY when a fold declared it needs it whole, and there is no other door to it
        return { answers, residency, bytes: sunk.bytes(), version, retrievedAt, ...('landed' in sunk ? { landed: resourceSnapshotOf(sunk.landed, version, retrievedAt) } : {}) };
      }
      return { capabilities: { live: false, pushdown: false }, snapshot, fold, close: async () => {} };
    },
  };
}
