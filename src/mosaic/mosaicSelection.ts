/**
 * MOSAIC SELECTION — THE PORT ANSWERED BY A LIVE MOSAIC `Selection`.
 *
 * The law it follows: interface + adapter + strategy. `src/selection` declares
 * the port in this package's own words and judges every spec ONCE
 * (`judge.ts`); this file takes that verdict and builds the real engine's
 * twin — every clause by Mosaic's own factories (`clausePoint`,
 * `clauseInterval`, composed with the real `and`/`or`/`not`/`literal`/`isIn`/
 * `column` — the neighbourhood is the one kind with no clause factory of its
 * own, so it stands on those SQL primitives alone), stood
 * on a real `Selection`, projected to OUR `CauseClause` beside it. Only this adapter
 * loads the optional engines through `mosaicSelection/peers.ts`.
 *
 * First customers: a host that runs a Mosaic coordinator and wants the log's
 * clauses on the same live selection its own clients answer to — beside the
 * clauses those clients push themselves (bench/x4 is the in-repo one);
 * `createSession({ selection: mosaicSelection() })`; the adapter tests, which
 * run against the real package.
 *
 * Data before code: the wrapper client → the port's shape → the factory door
 * → the standing ports → the door.
 */

import { type SelectionClause, Selection, MosaicClient } from './mosaicSelection/peers.js';
import type { Cause } from '../cause/index.js';
import {
  type NativeCauseMetadata, type MosaicSelectionPort, type MosaicSelectionOptions, ENGINE,
  MosaicRegisteredSource,
} from './mosaicSelection/types.js';
import {
  SelectionPortError, reject, type RegisteredSource, type CauseClause, type CauseClauseSpec,
  type SelectionOperation, type SelectionListener,
} from '../selection/index.js';
import { judge, rejectionOf } from '../selection/judge.js';
import { nativeOf, holdsMoments } from './mosaicSelection/predicate.js';
export { MosaicRegisteredSource, type MosaicSelectionOptions, type MosaicSelectionPort } from './mosaicSelection/types.js';

/** Read the cause back off a NATIVE clause (one taken from `native().selection.clauses` / `.active`), or undefined if it carries none. */
export function causeOf(clause: SelectionClause): Cause | undefined {
  return (clause.meta as NativeCauseMetadata | undefined)?.cause;
}

// ── the standing ports: one port per Selection, ever ────────────────────────

interface Standing {
  readonly port: MosaicSelectionPort;
  readonly clientFor: MosaicSelectionOptions['clientFor'];
}

// WHY module-level: the same law the registry keeps per id, kept per engine object — two ports on
// one Selection would be two wrapper identities, and the second could not read what the first stood
const standing = new WeakMap<Selection, Standing>();

function standingFor(selection: Selection, options: MosaicSelectionOptions): MosaicSelectionPort | undefined {
  const stood = standing.get(selection);
  if (stood === undefined) return undefined;
  if (options.clientFor !== undefined && options.clientFor !== stood.clientFor) {
    throw new SelectionPortError(
      reject(ENGINE, 'port', 'port-conflict', 'this Selection already stands behind a port minted with a different clientFor — one port per Selection, ever'),
    );
  }
  return stood.port;
}

// ── the door ────────────────────────────────────────────────────────────────

/**
 * Answer the selection port with a live Mosaic `Selection`. Hand it to the
 * log — `new CauseSelectionSession(mosaicSelection())` — or to a session —
 * `createSession({ selection: mosaicSelection() })` — and every commit's
 * clause lands on `native().selection` as a real Mosaic clause, cause on its
 * meta. Idempotent per `Selection`: a second call returns the port already
 * standing on it, and a different `clientFor` on that call throws.
 *
 * @param selection the `Selection` to stand clauses on; a fresh crossfilter by default.
 * @param options   `clientFor` — the host's real `MosaicClient` per source.
 */
export function mosaicSelection(selection: Selection = Selection.crossfilter(), options: MosaicSelectionOptions = {}): MosaicSelectionPort {
  const stood = standingFor(selection, options);
  if (stood !== undefined) return stood;

  // WHY WeakMaps, per port: each is an identity table the engine must agree
  // with — one client per source, one native clause per minted clause — and
  // none may outlive the objects it keys.
  const clients = new WeakMap<RegisteredSource, MosaicClient>();
  const natives = new WeakMap<CauseClause, SelectionClause>();
  const projections = new WeakMap<SelectionClause, CauseClause>();

  function client(source: RegisteredSource): MosaicClient {
    let known = clients.get(source);
    if (known === undefined) {
      // WHY the host's strategy first: Mosaic's skip/predicate compare against the REAL client the
      // coordinator queries for — a wrapper standing in for a view the host renders itself would
      // leave that view filtered by its own brush (the classic crossfilter self-filter bug)
      known = options.clientFor?.(source) ?? new MosaicRegisteredSource(source);
      clients.set(source, known);
    }
    return known;
  }

  function mint(spec: CauseClauseSpec): CauseClause {
    const verdict = judge(spec);
    // WHY the identity split: the native clause's `source` is the registry object itself (Mosaic
    // compares it by identity — a host pushing its own clauses with that source replaces ours, as
    // bench/x4 relies on); its `clients` are the engine's clients, because that set is typed and
    // compared as MosaicClients
    const native = nativeOf(spec, verdict.cause, { source: verdict.source, clients: new Set(verdict.clients.map(client)) });
    // WHY a range of moments is apart: the engine runs the rule's SQL for it (`momentsPredicate`), which is not the
    // byte the log has always recorded for that range. The record keeps its byte (the judge's, the built-in's); the
    // live `Selection` filters by the comparison the data engines run. Every other shape is a factory's own text.
    const byte = holdsMoments(spec) ? verdict.predicateSQL : native.predicate === null ? null : String(native.predicate);
    /* v8 ignore next 5 -- the byte law's own guard: parity of the judge's renderer with the real factories is pinned for every shape in src/data/predicate.test.ts, so the arm is unreachable until the peer drifts */
    if (byte !== verdict.predicateSQL) {
      throw new SelectionPortError(
        reject(ENGINE, 'clause', 'unsupported-shape', `byte law broken: the engine rendered ${String(byte)} where the judge rendered ${String(verdict.predicateSQL)}`),
      );
    }
    const clause: CauseClause = Object.freeze({
      kind: spec.kind,
      source: verdict.source,
      clients: new Set(verdict.clients),
      value: spec.value,
      predicateSQL: byte,
      meta: Object.freeze({ type: spec.kind, cause: Object.freeze(verdict.cause) }),
    });
    natives.set(clause, native);
    projections.set(native, clause);
    return clause;
  }

  function nativeFor(clause: CauseClause, operation: SelectionOperation): SelectionClause {
    const native = natives.get(clause);
    if (native === undefined) {
      throw new SelectionPortError(
        reject(ENGINE, operation, 'unknown-source', `a clause for "${String(clause?.source?.viewId)}" was not minted by this port — mint it through the port that stands it`),
      );
    }
    return native;
  }

  // WHY omit, never deny: a host's own interactors push clauses onto the same Selection with
  // sources this port can never replace; refusing the whole answer over one of them would make
  // the port unusable on exactly the host it exists for. `foreign()` is the counter.
  const clauses = (): readonly CauseClause[] => Object.freeze(selection.clauses.flatMap((native) => projections.get(native) ?? []));
  const foreign = (): readonly SelectionClause[] => Object.freeze(selection.clauses.filter((native) => !projections.has(native)));

  // WHY the port keeps its own listeners instead of Selection.addEventListener:
  // Mosaic's dispatcher calls callbacks synchronously only while no earlier
  // emit of the same tick is still settling — a second update in one tick is
  // queued to a microtask, where a throw never reaches update(). The port's
  // listener law (synchronous, throws propagate — what the log's outbound
  // try/catch files as a gap) must hold on every engine, so port listeners run
  // here, after the engine took the clause; native() listeners stay Mosaic's.
  const listeners = new Set<SelectionListener>();

  const port: MosaicSelectionPort = {
    engine: ENGINE,
    // WHY read off the resolver: Mosaic's skip is `cross && clients.has(client)`, so on an
    // intersect/union/single Selection self-exclusion is off, and the dial must say so
    capabilities: { liveSelection: true, canSkip: selection.resolver.cross },
    clause(spec) {
      try {
        return mint(spec);
      } catch (error) {
        return rejectionOf(ENGINE, error);
      }
    },
    update(clause) {
      // Mosaic's own resolve (drop the same source, keep with a predicate) runs inside update()
      selection.update(nativeFor(clause, 'update'));
      if (listeners.size === 0) return;
      const now = clauses();
      for (const fn of listeners) fn(now);
    },
    clauses,
    skip: (source, clause) => selection.skip(client(source), nativeFor(clause, 'skip')),
    listen(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    native: () => ({ ok: true, selection }),
    client,
    foreign,
  };
  standing.set(selection, { port, clientFor: options.clientFor });
  return port;
}
