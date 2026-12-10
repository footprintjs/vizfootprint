/**
 * THE CHECK OF EVERY REF in the records that carry a claim — or that hold a
 * ref which no longer reaches its target — derived at a read and never stored.
 * One pass in a fixed order; at most {@link CLAIMS_PER_READ} claims whose
 * position is held on the words' lineage are judged, and every claim past that
 * is served `not-checked` with the reason `limit` — never left out.
 *
 * A record with no claim is served as stored while every ref it holds reaches
 * a target held on its words' lineage. When one does not (a bookmark or a
 * saved selection let go, a commit on another path), the record is served with
 * a check on every ref, so a reader is told which link is broken instead of
 * pressing a link that goes nowhere — or somewhere else.
 */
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
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
/** A stored ref or claim the door would not admit: served, never read as a number. */
const NOT_READ = 'claim-not-read';

/** The key a slot's checks are served under. */
export const claimKey = (subject: string, slot: string): string => `${subject}\u0000${slot}`;

export class ClaimChecker {
  readonly #cache = new CountCache();

  /**
   * The checks of every subject whose refs carry a claim, in the order given. A subject with none is left out,
   * and served as stored, unless one of its refs no longer reaches its target (`not-held`, `off-branch`).
   */
  async check(subjects: readonly ClaimSubject[], port: ClaimPort): Promise<ReadonlyMap<string, readonly ClaimCheck[]>> {
    const out = new Map<string, readonly ClaimCheck[]>();
    let counted = 0;
    const admit = (): boolean => counted++ < CLAIMS_PER_READ;
    for (const subject of subjects) {
      const checks: ClaimCheck[] = [];
      for (const ref of subject.refs) checks.push(await this.#checkRef(ref, subject, port, admit));
      // with no claim, every check is a lookup (no count, nothing admitted): served only when a link is broken
      if (carriesClaim(subject.refs) || checks.some((c) => c.status === 'not-held' || c.status === 'off-branch')) out.set(subject.key, checks);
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
  async #checkRef(ref: unknown, { text, lineage }: ClaimSubject, port: ClaimPort, admit: () => boolean): Promise<ClaimCheck> {
    if (!isObject(ref)) return { status: 'not-checked', reason: NOT_READ };
    if (ref.claim === undefined) return this.#cites(ref, lineage, port);
    if (!storedClaimReadable(ref, text)) return { status: 'not-checked', reason: NOT_READ };
    const commit = port.commit(ref.commit);
    if (commit === undefined) return { status: 'not-held' };
    const at = commit.id;
    if (!lineage.has(at)) return { status: 'off-branch', at };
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

  /** A ref with no claim, in a record that carries one: what it cites, and whether that is held on the words' lineage. */
  #cites(ref: Record<string, unknown>, lineage: ReadonlySet<string>, port: ClaimPort): ClaimCheck {
    if (ref.saved !== undefined) return port.savedHeld(ref.saved) ? { status: 'cites' } : { status: 'not-held' }; // a saved selection has no position
    const id = ref.commit ?? port.bookmark(ref.bookmark); // the door admits exactly one target
    const commit = id === undefined ? undefined : port.commit(id);
    if (commit === undefined) return { status: 'not-held' };
    return lineage.has(commit.id) ? { status: 'cites', at: commit.id } : { status: 'off-branch', at: commit.id };
  }
}
