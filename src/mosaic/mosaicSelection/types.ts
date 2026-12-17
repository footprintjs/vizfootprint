import { MosaicClient, Selection, type SelectionClause, type ClauseMetadata } from './peers.js';
import type { RegisteredSource, SelectionPort } from '../../selection/index.js';
import type { Cause } from '../../cause/index.js';

export const ENGINE = 'mosaic';

// ── the wrapper: the client a source answers to when the host has none ──────

/**
 * The engine's view of a source. Mosaic types a clause's `clients` as
 * `Set<MosaicClient>` and its only runtime read of that set is an identity
 * `Set.has(client)` (Selection.js:278-283, measured on 0.28.1), so the
 * cross-filter self-exclusion a host sees through `Selection.skip` /
 * `Selection.predicate(client)` rests on handing Mosaic the SAME object every
 * time. `MosaicClient` has no private fields and inert defaults (`prepare()`
 * no-ops, `query()` returns null), so an instance that is never
 * coordinator-connected is honestly a client and does nothing.
 *
 * Minted only by a port's `client()` — never `new` it yourself: a second
 * wrapper for the same source is a second identity, and `skip()` would
 * silently answer false for it. A host whose views ARE MosaicClients names
 * them through `clientFor` instead, and no wrapper is minted for those.
 */
export class MosaicRegisteredSource extends MosaicClient {
  /** The port-side identity this wrapper stands for. */
  readonly source: RegisteredSource;

  constructor(source: RegisteredSource) {
    super();
    this.source = source;
  }
}

// ── the port's shape: what only a Mosaic host can want ──────────────────────

export interface MosaicSelectionOptions {
  /**
   * The host's REAL `MosaicClient` for a source — the view the coordinator
   * queries for. Consulted once per source, before the default wrapper is
   * minted, and memoized: what it answers is what `Selection.skip` and
   * `Selection.predicate(client)` compare against. Answer `undefined` for a
   * source the host does not view itself.
   */
  readonly clientFor?: (source: RegisteredSource) => MosaicClient | undefined;
}

export interface MosaicSelectionPort extends SelectionPort {
  readonly engine: 'mosaic';
  /** The live `Selection` every clause is stood on — for a coordinator, a `MosaicClient`, or `remove(source)`. Never a rejection here. */
  native(): { readonly ok: true; readonly selection: Selection };
  /** The ONE `MosaicClient` a source answers to — the host's own (`clientFor`) or the port's wrapper — the identity `Selection.skip` / `Selection.predicate(client)` compare against. */
  client(source: RegisteredSource): MosaicClient;
  /**
   * The clauses standing on the live `Selection` that did NOT come through
   * this port — a host's own interactors push theirs onto the same bus.
   * `clauses()` omits them (they carry no cause and no registry identity);
   * this is the counter that keeps the omission honest.
   */
  foreign(): readonly SelectionClause[];
}

/** Mosaic's `ClauseMetadata` plus the two-slot cause, riding on the native clause. */
export interface NativeCauseMetadata extends ClauseMetadata {
  cause: Cause;
}

// ── the factory door: spec → the REAL Mosaic clause ─────────────────────────

export interface FactoryOptions {
  source: RegisteredSource;
  clients: Set<MosaicClient>;
}
