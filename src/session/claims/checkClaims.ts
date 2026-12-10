/**
 * THE CHECK OF EVERY REF in the records that carry a claim, derived at a read
 * and never stored. One pass in a fixed order; at most {@link CLAIMS_PER_READ}
 * claims whose position is held on the words' lineage are judged, and every
 * claim past that is served `not-checked` with the reason `limit` — never
 * left out. A commit on the words' lineage, or one that descends from its tip
 * (words that cite where the session went next), is on their path; any other
 * held commit is `off-branch`.
 *
 * A record with refs and NO claim is asked one question only ({@link
 * ClaimChecker.held}): does the session still hold what each ref cites? It is
 * served as stored while every target is held; when one is not (a bookmark or
 * a saved selection let go, a commit the log does not hold), it is served with
 * a check on every ref — `cites` or `not-held`, never `off-branch` — so a
 * reader is told which link is broken. That answer is a lookup per ref: no
 * fold, no lineage, nothing counted.
 */
import type { CommitRecord } from '../../log/index.js';
import { carriesClaim, storedClaimReadable, type ClaimCheck } from '../../prose/index.js';
import { CountCache } from './cache.js';
import { standAt } from './position.js';
import { MEASURE_READERS } from './readers.js';
import type { ClaimPort } from './port.js';

/**
 * How many claims one read judges. Measured on the memory engine through the
 * real path (`./README.md`, "The limit"): one check not yet cached takes about
 * 0.05 ms over 1,000 rows and about 2.6 ms over 100,000, so 16 add at most
 * about 42 ms to a read over 100,000 rows. A claim whose count the cache holds
 * still counts against it, so the same position always serves the same checks.
 */
export const CLAIMS_PER_READ = 16;

/** One record's refs and the lineage of its words: the commits root→the commit that landed them. */
export interface ClaimSubject {
  /** Where the checks are served: `subject` and `slot` joined by {@link claimKey}. */
  readonly key: string;
  /** The refs AS STORED: a replay does not judge them, so each is read as unknown data (`#checkRef`). */
  readonly refs: readonly unknown[];
  /** The record's text AS STORED: a claim's span is read in it by the door's digit rule. */
  readonly text: unknown;
  readonly lineage: ReadonlySet<string>;
  /** The last commit of {@link ClaimSubject.lineage} (null when it is empty): a commit that descends from it is on the words' path too. */
  readonly tip: string | null;
}

/** One record with refs and no claim: asked only whether the session still holds what each ref cites. */
export interface CitingSubject {
  readonly key: string;
  /** The refs AS STORED, read as unknown data. */
  readonly refs: readonly unknown[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A stored ref or claim the door would not admit: served, never read as a number. */
const NOT_READ = 'claim-not-read';

/** The key a slot's checks are served under. */
export const claimKey = (subject: string, slot: string): string => `${subject}\u0000${slot}`;

export class ClaimChecker {
  readonly #cache = new CountCache();

  /** The checks of every subject whose refs carry a claim, in the order given; a subject with none is left out, and served as stored. */
  async check(subjects: readonly ClaimSubject[], port: ClaimPort): Promise<ReadonlyMap<string, readonly ClaimCheck[]>> {
    const out = new Map<string, readonly ClaimCheck[]>();
    let counted = 0;
    const admit = (): boolean => counted++ < CLAIMS_PER_READ;
    for (const subject of subjects) {
      if (!carriesClaim(subject.refs)) continue;
      const checks: ClaimCheck[] = [];
      for (const ref of subject.refs) checks.push(await this.#checkRef(ref, subject, port, admit));
      out.set(subject.key, checks);
    }
    return out;
  }

  /**
   * The checks of the records with no claim whose refs name something the session no longer holds — every ref of
   * such a record, `cites` or `not-held`. A record whose every target is held is left out, and served as stored.
   * Never a lineage, never `off-branch`: words with no claim say nothing about a path, only that they point somewhere.
   */
  held(subjects: readonly CitingSubject[], port: Pick<ClaimPort, 'commit' | 'bookmark' | 'savedHeld'>): ReadonlyMap<string, readonly ClaimCheck[]> {
    const out = new Map<string, readonly ClaimCheck[]>();
    for (const { key, refs } of subjects) {
      const checks = refs.map((ref): ClaimCheck => (isObject(ref) ? heldCheck(ref, port) : { status: 'not-checked', reason: NOT_READ }));
      if (checks.some((c) => c.status === 'not-held')) out.set(key, checks);
    }
    return out;
  }

  /**
   * One ref's check. A STORED CLAIM IS NEVER TRUSTED: a log written before
   * claims had a meaning (3.1.0 stored a ref's `claim` as given), by another
   * build or by hand reaches here unjudged, so a ref that carries a claim is
   * judged first with the door's whole rule (`../../prose/claim.ts` ·
   * `storedClaimReadable`: the span, a `commit` as the one target — never a
   * bookmark or a saved selection —, the shape and the digit rule) and served
   * `claim-not-read` when it fails any part, before anything is read. A table
   * the dashboard does not hold is named as that.
   */
  async #checkRef(ref: unknown, subject: ClaimSubject, port: ClaimPort, admit: () => boolean): Promise<ClaimCheck> {
    if (!isObject(ref)) return { status: 'not-checked', reason: NOT_READ };
    if (ref.claim === undefined) return cites(ref, subject, port);
    const { text } = subject;
    if (!storedClaimReadable(ref, text)) return { status: 'not-checked', reason: NOT_READ };
    const commit = port.commit(ref.commit);
    if (commit === undefined) return { status: 'not-held' };
    const at = commit.id;
    if (!onPath(commit, subject, port)) return { status: 'off-branch', at };
    const claim = ref.claim;
    // no table named: the dashboard's only table — with several, the claim does not say which (the door refuses it)
    const table = claim.table ?? (port.tables.length > 1 ? undefined : port.defaultTable);
    const now = table === undefined ? undefined : port.tableNow(table);
    if (table === undefined || now === undefined) return { status: 'not-checked', at, reason: 'table-missing' };
    if (!admit()) return { status: 'not-checked', at, reason: 'limit' }; // judged before any fold or count: past the limit a claim costs nothing
    // `computed` is judged on every clause in force there, before the narrowing: a column an act computed
    // on another branch is absent at the cursor, and dropping its clause would count the wrong rows
    const found = standAt(commit, table, now, port.clausesAt(at, table));
    if ('reason' in found) return { status: 'not-checked', at, reason: found.reason };
    // a filter that travels a relation to this table is applied by a chart on it and not by this count:
    // `holds` and `differs` are served only when the two counts are one
    if (await port.relationFilterAt(at, table)) return { status: 'not-checked', at, reason: 'relation-filter' };
    const stand = { ...found, clauses: await port.judgeable(table, found.clauses) };
    const key = CountCache.key(claim.measure, table, at, stand.extent, now.version);
    let recorded = this.#cache.get(key);
    if (recorded === undefined) {
      const reading = await MEASURE_READERS[claim.measure].read(claim, stand, port);
      if ('reason' in reading) return { status: 'not-checked', at, reason: reading.reason }; // an engine that did not answer is asked again next read
      recorded = reading.value;
      this.#cache.set(key, recorded);
    }
    return { status: recorded === claim.value ? 'holds' : 'differs', recorded, at };
  }
}

/** What a ref with no claim cites, when the session still holds it: the commit, or `null` for a held saved selection (it has no position). */
function citedCommit(ref: Record<string, unknown>, port: Pick<ClaimPort, 'commit' | 'bookmark' | 'savedHeld'>): CommitRecord | null | undefined {
  if (ref.saved !== undefined) return port.savedHeld(ref.saved) ? null : undefined;
  const id = ref.commit ?? port.bookmark(ref.bookmark); // the door admits exactly one target
  return id === undefined ? undefined : port.commit(id);
}

/** A ref in a record with no claim: held or not — nothing else is asked. */
function heldCheck(ref: Record<string, unknown>, port: Pick<ClaimPort, 'commit' | 'bookmark' | 'savedHeld'>): ClaimCheck {
  const commit = citedCommit(ref, port);
  return commit === undefined ? { status: 'not-held' } : commit === null ? { status: 'cites' } : { status: 'cites', at: commit.id };
}

/** A ref with no claim, in a record that carries one: what it cites, and whether that is on the words' path. */
function cites(ref: Record<string, unknown>, subject: ClaimSubject, port: ClaimPort): ClaimCheck {
  const commit = citedCommit(ref, port);
  if (commit === undefined) return { status: 'not-held' };
  if (commit === null) return { status: 'cites' };
  return onPath(commit, subject, port) ? { status: 'cites', at: commit.id } : { status: 'off-branch', at: commit.id };
}

/**
 * Is the commit on the words' path: on their lineage, or a descendant of its
 * tip (the words were written, or declared, before the session went there)?
 * Walks parents from the commit to the first one on the lineage; a parent the
 * log does not hold, or a cycle, ends the walk off the path.
 */
function onPath(commit: CommitRecord, { lineage, tip }: ClaimSubject, port: ClaimPort): boolean {
  const seen = new Set<string>();
  let at: CommitRecord | undefined = commit;
  while (at !== undefined && !seen.has(at.id)) {
    if (lineage.has(at.id)) return at === commit || at.id === tip;
    if (at.parent === null) return tip === null;
    seen.add(at.id);
    at = port.commit(at.parent);
  }
  return false;
}
