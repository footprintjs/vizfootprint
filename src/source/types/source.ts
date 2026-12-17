import type { ResourceSnapshot, ResourceDecl, ResourceHandle } from './resource.js';
import type { Row } from '../../data/types.js';

/** What shape the bytes are. */
export const SOURCE_FORMATS = ['rows', 'csv', 'json'] as const;
export type SourceFormat = (typeof SOURCE_FORMATS)[number];

/** How the data travels. A host supplies the adapter for its own opaque locator. */
export const SOURCE_VIAS = ['inline', 'file', 'http', 'host'] as const;
export type SourceVia = (typeof SOURCE_VIAS)[number];

/**
 * HOW THE DATA ARRIVES, and the ONE question that separates the kinds:
 *
 * > **Is a partial answer a usable answer?**
 *
 * `whole` — it is NOT an answer. Half a protein alignment is the first N
 * sequences *in file order*, a biased subset a conservation score would be
 * silently wrong over. A number over it says which VERSION, as today.
 *
 * `growing` — it IS an answer, over a prefix. The first thousand rows of a time
 * series are a real picture **if the number says it is over a thousand**. A
 * number over it says which **extent** ({@link SourceInfo.extent}), and the
 * commit records the extent it was true of (`../log/log.ts` ·
 * `CommitRecord.extents`, and {@link SourceInfo.arrival} for where the extent
 * of the LATEST reading is read off).
 *
 * TWO WORDS AND NOT THREE. `live` — a feed, where the partial answer is the
 * only answer there is and a number says *as of when* — is named in
 * `docs/proposals/data-arrival.md` §1 and is deliberately NOT in this
 * vocabulary: the cursor depends on the record being immutable, so a feed must
 * accumulate OUTSIDE the record and land by an act at a declared moment, and a
 * word here that every door refused would be a promise this version does not
 * keep. The union is open to a third entry; the implementation is its own
 * packet, last in that document's Order for a stated reason.
 *
 * ABSENT MEANS `whole`, and a def that declares nothing behaves byte-identically
 * to one written before this tag existed — no extent is taken, no commit carries
 * one, no read is bounded.
 */
export const SOURCE_ARRIVALS = ['whole', 'growing'] as const;
export type SourceArrival = (typeof SOURCE_ARRIVALS)[number];

/** A table's source, as a def states it. Inert data (R12): echoed, never executed. */
export interface SourceDecl {
  readonly format: SourceFormat;
  readonly via: SourceVia;
  /**
   * Whether a partial reading of this source is a usable answer — see
   * {@link SOURCE_ARRIVALS}. Absent is `whole`.
   *
   * A `growing` source is HELD TO ITS DECLARATION: a re-read whose rows do not
   * EXTEND the reading already landed is refused `not-growing` by name
   * (`../def/buildDashboard.ts` · `notGrowing`), never quietly accepted — the
   * same answer a monotone fold's claim gets, falsified rather than trusted.
   */
  readonly arrival?: SourceArrival;
  /** Inline payload, file path, URL, or required plain locator data for the host adapter. */
  readonly at?: unknown;
  /** Per-carrier options, echoed to the adapter (a CSV delimiter, a JSON path). */
  readonly options?: Readonly<Record<string, unknown>>;
}

/** What a source can do, declared when it opens — only what is declared may be relied on. */
export interface SourceCapabilities {
  /** The source can deliver deltas after the snapshot. */
  readonly live: boolean;
  /** The source can be asked with a predicate. Always false today: a source produces rows, the query port judges them. */
  readonly pushdown: false;
}

/** One reading of a source: the rows, a version the adapter can vouch for, and when it was read. */
/** What a snapshot may be asked: an abort signal, and the version the caller already holds (a conditional read). */
export interface SnapshotOptions {
  readonly signal?: AbortSignal;
  /**
   * The version the caller holds; a carrier that can tell answers `{ unchanged: true }`
   * without moving the bytes. Each carrier's version is only as sharp as what it
   * vouches for: the file carrier's `mtime;size` reads "unchanged" for bytes rewritten
   * in the same second at the same size (a restored mtime, a coarse file system);
   * the http carrier trusts the server's validator. A hash would cost the read the
   * conditional exists to avoid, so the assumption is stated rather than hidden.
   */
  readonly sinceVersion?: string;
}

/** The answer to a conditional read whose version still holds. */
export interface SourceUnchanged {
  readonly unchanged: true;
  readonly version: string;
}

/** ONE test for both landings: a table's snapshot and a resource's answer the same `{ unchanged }` from the same carriers, so a second predicate would be a second thing to keep in step. */
export const isUnchanged = (s: SourceSnapshot | ResourceSnapshot | SourceUnchanged): s is SourceUnchanged => 'unchanged' in s;

export interface SourceSnapshot {
  readonly rows: readonly Row[];
  /** What the adapter knows of the bytes' identity: a file's modification time and size, an inline payload's length. */
  readonly version: string;
  /** ISO 8601. */
  readonly retrievedAt: string;
}

export interface SourceHandle {
  readonly capabilities: SourceCapabilities;
  /**
   * The rows as of now. A carrier honours `signal` where its transport can be
   * cut (a read, a request) and answers `sinceVersion` with `{ unchanged }`
   * when its version still holds (a stat, a 304, a hash compare); a delta
   * channel gated by `live` arrives with the streaming carrier.
   */
  snapshot(options?: SnapshotOptions): Promise<SourceSnapshot | SourceUnchanged>;
  close(): Promise<void>;
}

/** The port a carrier implements: one file per carrier, never a vendor's spelling in the core. */
export interface SourceAdapter {
  readonly via: SourceVia;
  open(decl: SourceDecl, ctx: { readonly table: string }): Promise<SourceHandle>;
  /**
   * The SAME carrier, asked for a RESOURCE: the same transport, the same
   * version, the decode step skipped (there are no columns to judge, so
   * `decodeRows` and the guards that judge a landing against a table's
   * declaration cannot and must not apply).
   *
   * OPTIONAL so a carrier written before resources existed is still a valid
   * adapter; a host that declares a resource on such a via is refused
   * `no-adapter` by name (`./open.ts` · `openResource`), never handed rows instead.
   */
  openResource?(decl: ResourceDecl, ctx: { readonly resource: string }): Promise<ResourceHandle>;
}

/** What a built dashboard records about a table's source — the provenance a caption may quote. */
export interface SourceInfo {
  readonly format: SourceFormat;
  readonly via: SourceVia;
  /** The locator, when it was a string (an inline payload is not repeated). */
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  /**
   * How many rows the LAST READING held — and, when {@link arrival} is
   * `'growing'`, the EXTENT of that reading.
   *
   * WHY THE SAME NUMBER ANSWERS BOTH, and why the extent is still a new thing:
   * this count is a fact about **the last read**, which is what a provenance
   * row is for. The extent on a COMMIT (`../log/log.ts` ·
   * `CommitRecord.extents`) is a fact about **what a number was true of**, and
   * the two diverge the moment a second reading lands — this row moves to the
   * new count, the commit keeps the old one. A second field here would be two
   * names for one number and would go stale at exactly the same moment.
   */
  readonly rows: number;
  /**
   * `'growing'` when the def declared it — **ABSENT when the source is whole**,
   * which is what a source that declares nothing is (the `state?: 'arriving'`
   * precedent on {@link ResourceInfo}: a word that is only ever one word is
   * carried only when it is true). It is what tells a reader that `rows` above
   * is an EXTENT rather than a total.
   */
  readonly arrival?: 'growing';
}
