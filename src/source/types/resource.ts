import type { SourceVia, SourceCapabilities, SourceUnchanged, SnapshotOptions } from './source.js';
import type { DeclaredFold, FoldAnswerObserver, Residency } from '../fold/types.js';
import type { ResourceProgressObserver } from '../progress.js';

// ── resources: a declared source that is NOT a table ─────────────────────────

/**
 * What shape a RESOURCE lands in. A resource is a declared source that is not a
 * table — a protein structure file, a GeoJSON geometry, a font, a shader — so it
 * has no columns to judge and there is nothing to decode: `bytes` answers a
 * `Uint8Array`, `text` a string, and that is the whole vocabulary.
 *
 * WHY it is a SECOND list beside {@link SOURCE_FORMATS} rather than two more
 * entries in it: a format there names a shape rows are PARSED out of, and every
 * reader of that list (the decoder's switch, the def door's sentence, guard 1's
 * contradiction set) is about rows. `bytes` in that list would be a format the
 * decoder has no arm for — the law is that a resource is never rows, and one
 * list per question is how it is kept.
 */
export const RESOURCE_FORMATS = ['bytes', 'text'] as const;
export type ResourceFormat = (typeof RESOURCE_FORMATS)[number];

/**
 * A resource, as a def states it: the same three tags a table's source carries
 * — what shape it lands in (`format`), how it travels (`via`, the SAME
 * {@link SOURCE_VIAS} vocabulary), where it lives (`at`) — judged at the def
 * door in the same shape and refused in the same words. Inert data (R12).
 */
export interface ResourceDecl {
  readonly format: ResourceFormat;
  readonly via: SourceVia;
  /** Inline payload, file path, URL, or required plain locator data for the host adapter. */
  readonly at?: unknown;
  /** Per-carrier options, echoed to the adapter. */
  readonly options?: Readonly<Record<string, unknown>>;
}

/**
 * One reading of a resource: the bytes as the declaration asked for them, a
 * version the carrier can vouch for, and when it was read — `version` and
 * `retrievedAt` are exactly what a {@link SourceSnapshot} carries, from exactly
 * the same carrier code, because what a carrier can vouch for does not depend
 * on whether rows come out of the bytes.
 *
 * DISCRIMINATED on `format` so a reader narrows `body` instead of testing it: a
 * consumer that has to ask `instanceof Uint8Array` is a consumer the
 * declaration already answered for.
 */
export type ResourceSnapshot =
  | { readonly format: 'bytes'; readonly body: Uint8Array; readonly version: string; readonly retrievedAt: string }
  | { readonly format: 'text'; readonly body: string; readonly version: string; readonly retrievedAt: string };

/**
 * The resource twin of {@link SourceHandle} — the same capabilities and the
 * same conditional read, answering bytes instead of rows.
 *
 * THE LAW IN THE TYPE, and not in a comment: **only a CONDITIONAL read can
 * answer `unchanged`.** A read that holds no `sinceVersion` gives a carrier
 * nothing to compare, so there is no version it could vouch for and no honest
 * way for it to say "the same as what you have". The two overloads say exactly
 * that, which is why no caller of a first read carries a guard against an
 * answer it cannot receive: the build door's `readResource`
 * (`../def/buildDashboard.ts`) reads with no version and is handed a
 * `ResourceSnapshot`, and only the refresh door, which holds one, sees the
 * union.
 *
 * A carrier implements it as an overloaded function DECLARATION — three lines
 * of signature it cannot get wrong, rather than one cast in a factory, since a
 * single reader returning the union is not assignable to the narrow overload
 * and a cast there would put the promise back where a comment used to be.
 */
export interface ResourceHandle {
  readonly capabilities: SourceCapabilities;
  snapshot(options?: ResourceSnapshotOptions & { readonly sinceVersion?: undefined }): Promise<ResourceSnapshot>;
  snapshot(options: ResourceSnapshotOptions & { readonly sinceVersion: string }): Promise<ResourceSnapshot | SourceUnchanged>;
  /**
   * THE SECOND DOOR: **attach declared computations to the bytes as they
   * arrive** instead of landing them (`./fold/README.md`). `snapshot` lands a
   * body; `fold` runs folds over one, and whether the body is HELD at all is
   * derived from where those folds attached — `whole` present, it lands exactly
   * as `snapshot` lands it; none, and the body streams through and is never a
   * buffer.
   *
   * OPTIONAL for the reason `SourceAdapter.openResource` is: a carrier written
   * before folds existed is still a valid handle, and a host that asks one for
   * a fold is refused `no-adapter` by name (`./open.ts` · `foldResource`)
   * rather than handed a whole body it did not ask for. Only a carrier whose
   * transport can hand over PARTS has anything to declare here: the `file`
   * carrier reads through `readFile` and an `inline` payload is the def's own
   * text, so both would be claiming a residency win they cannot deliver.
   */
  fold?(folds: readonly DeclaredFold[], options?: ResourceFoldOptions): Promise<ResourceFoldResult>;
  close(): Promise<void>;
}

/**
 * What a FOLD read may be asked. It is deliberately NOT
 * {@link ResourceSnapshotOptions}: there is no `sinceVersion`, because a
 * conditional read's honest answer is "unchanged, and no bytes moved", and a
 * fold read exists to move bytes past a computation. A cursor over versions it
 * already folded is its own packet.
 */
export interface ResourceFoldOptions {
  /** Cut the transfer off. Honoured mid-stream, exactly as a progressive read honours it. */
  readonly signal?: AbortSignal;
  /** How the transfer is going — the same report, from the same place (`./progress.ts`). */
  readonly onProgress?: ResourceProgressObserver;
  /**
   * An answer AS SOON AS IT IS COMPUTED, so a screen can say "PF00545.26 ·
   * 3,982 sequences · reading…" in the first second. The same values ride
   * {@link ResourceFoldResult.answers} at the end, so a host that ignores this
   * loses nothing; an observer that throws changes nothing either
   * (`./fold/run.ts` · `reportAnswer`).
   */
  readonly onFoldValue?: FoldAnswerObserver;
}

/**
 * What a fold read answers: what the folds said, what the read did with the
 * bytes, and the same provenance a landing carries.
 *
 * **WHERE RESIDENCY IS REPORTED, and why here.** It is a fact about a READ and
 * its declarations, not about the resource — the same resource folded twice may
 * be resident once and not the other time — so it rides the read's own answer
 * and never `ResourceInfo`, which is the record. And the answers ride here and
 * never the overview: values never ride the overview (`./README.md`).
 */
export interface ResourceFoldResult {
  /** name → the last answer that fold gave, which for an `incremental` fold is the one over the whole body. */
  readonly answers: Readonly<Record<string, unknown>>;
  /** DERIVED from the declarations, never asked for: `retained` when some fold attached at `whole`, else `streamed`. */
  readonly residency: Residency;
  /** How many bytes went past — the SIZE, which is the one thing a reader can be told about a body it may not be handed. */
  readonly bytes: number;
  /** What the carrier vouches for, and byte-identical to the version the same bytes land under: the content name is folded as bytes arrive (`../name/contentName.ts`). */
  readonly version: string;
  /** ISO 8601. */
  readonly retrievedAt: string;
  /**
   * The body — present EXACTLY when `residency` is `retained`, and then
   * byte-identical to what `snapshot()` lands. Absent when the read streamed:
   * there is no door to bytes nobody declared they need whole, which is the
   * point rather than an omission.
   */
  readonly landed?: ResourceSnapshot;
}

/**
 * What a RESOURCE read may be asked beyond what a table's may ({@link SnapshotOptions}):
 * **tell me how it is going.**
 *
 * BYTES MAY ARRIVE PROGRESSIVELY, AND A RESOURCE IS NOT LANDED UNTIL IT IS
 * WHOLE. A host that passes `onProgress` is told what has arrived as it
 * arrives; it is never handed a partial body, because a partially arrived
 * resource is not a shorter version of the answer — half a protein alignment is
 * the first N sequences in file order, a biased subset, and a number computed
 * from it would be wrong in a way no reader could see. So a read that does not
 * finish lands NO version, is refused by name, and leaves the previous bytes
 * standing (../source/README.md, the law).
 *
 * Passing NEITHER `onProgress` NOR `signal` is byte-identical to a read written
 * before either existed: the carrier takes the whole body in one act, exactly
 * as it always did.
 *
 * It is an option on the RESOURCE read and not on {@link SnapshotOptions},
 * because a table's rows are a different act with a different honesty: rows
 * land in an engine and a partial landing is already covered by the row-key
 * law, so streaming for table sources is its own packet and not a promise this
 * one makes.
 */
export interface ResourceSnapshotOptions extends SnapshotOptions {
  /**
   * Told as bytes arrive — a REPORT, never a record (`./progress.ts`): it
   * reaches no commit, nothing computes from it, and an observer that throws
   * cannot change the read's outcome. A REQUEST rather than a guarantee: a
   * carrier reports what its transport can honestly say, and one that hands back
   * a whole body reports once or not at all.
   */
  readonly onProgress?: ResourceProgressObserver;
}

/**
 * What a built dashboard records about a declared resource — FACTS, and never
 * the payload (values never ride the overview, and bytes are not even a value).
 * `bytes` is the SIZE of what landed, which is the one thing a reader can be
 * told about a body it may not be handed.
 */
export interface ResourceInfo {
  readonly format: ResourceFormat;
  readonly via: SourceVia;
  /** The locator, when it was a string (an inline payload is not repeated). */
  readonly at?: string;
  readonly version: string;
  readonly retrievedAt: string;
  /** How many BYTES landed — the size, never the payload. */
  readonly bytes: number;
  /**
   * THE RESOURCE'S STATE, and the smallest honest vocabulary for it:
   * `'arriving'` while a read for this resource is in flight, and **ABSENT when
   * the bytes above are simply held** — a reader asking for provenance while a
   * 169 MB body is on the wire deserves to learn that it is arriving rather
   * than to see a row that looks settled.
   *
   * Every OTHER field on this row still describes the bytes that are HELD —
   * yesterday's, when a re-read is in flight — which is the honesty: a
   * partially arrived resource lands no version, so there is nothing newer to
   * describe. Unlike a progress report this IS a fact, which is why it rides
   * the overview at all.
   *
   * Two words and not three: there is no `'refused'`, because a refused
   * re-fetch leaves the held bytes standing and is REPORTED where a refusal
   * belongs (`RefreshResult.resources`, the journal) rather than smuggled onto
   * a provenance row that would then need something to clear it; and no
   * `'absent'`, because a dashboard does not exist until every declared
   * resource has landed, so no reader can ask about one that has not.
   */
  readonly state?: 'arriving';
}
