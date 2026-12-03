/**
 * THE CHECK OF EVERY REF in the records that carry a claim, derived at a read
 * and never stored. One pass in a fixed order; at most {@link CLAIMS_PER_READ}
 * claims whose position is held on the words' lineage are judged, and every
 * claim past that is served `not-checked` with the reason `limit` — never
 * left out.
 */
import { carriesClaim, isProseClaim, type ClaimCheck } from '../../prose/index.js';
import { CountCache } from './cache.js';
import { standAt } from './position.js';
import { MEASURE_READERS } from './readers.js';
import type { ClaimPort, HeldBookmark } from './port.js';
import { COMMIT_ID_PREFIX, numberOf } from '../../def/recordIds.js';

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
  readonly lineage: ReadonlySet<string>;
  /** The `describe` commit that landed the words; absent for words the definition declares, written before any bookmark. */
  readonly landedBy?: string;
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
   * One ref's check. A STORED CLAIM IS NEVER TRUSTED: a log written before
   * claims had a meaning (3.1.0 stored a ref's `claim` as given) or by hand
   * reaches here unjudged, so the ref and its claim are judged with the door's
   * own shape rule (`../../prose/claim.ts` · `claimFaults`) before anything is
   * read, and a table the dashboard does not hold is named as that.
   */
  async #checkRef(ref: unknown, { lineage, landedBy }: ClaimSubject, port: ClaimPort, admit: () => boolean): Promise<ClaimCheck> {
    if (!isObject(ref)) return { status: 'not-checked', reason: NOT_READ };
    if (ref.saved !== undefined) {
      // a saved selection has no position: cited, never counted (the door refuses a claim on one)
      if (!port.savedHeld(ref.saved)) return { status: 'not-held' };
      return ref.claim === undefined ? { status: 'cites' } : { status: 'not-checked', reason: NOT_READ };
    }
    const id = ref.commit ?? citedBookmark(port.bookmark(ref.bookmark), landedBy); // the door admits exactly one target
    const commit = id === undefined ? undefined : port.commit(id);
    if (commit === undefined) return { status: 'not-held' };
    const at = commit.id;
    if (!lineage.has(at)) return { status: 'off-branch', at };
    const claim = ref.claim;
    if (claim === undefined) return { status: 'cites', at };
    if (!isProseClaim(claim)) return { status: 'not-checked', at, reason: NOT_READ };
    // no table named: the dashboard's only table — with several, the claim does not say which (the door refuses it)
    const table = claim.table ?? (port.tables.length > 1 ? undefined : port.defaultTable);
    const now = table === undefined ? undefined : port.tableNow(table);
    if (table === undefined || now === undefined) return { status: 'not-checked', at, reason: 'table-missing' };
    if (!admit()) return { status: 'not-checked', at, reason: 'limit' }; // judged before any fold or count: past the limit a claim costs nothing
    // `computed` is judged on every clause in force there, before the narrowing: a column an act computed
    // on another branch is absent at the cursor, and dropping its clause would count the wrong rows
    const found = standAt(commit, table, now, port.clausesAt(at, table));
    if ('reason' in found) return { status: 'not-checked', at, reason: found.reason };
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

/**
 * The commit a bookmark ref stands at — only when the bookmark held under
 * that id is the one that existed when the words were written. One minted
 * after the `describe` commit that landed them (a replay into a fresh store
 * mints `b1` again) is another bookmark that happens to share the id, so the
 * cited one is not held: never read at the new one's position. Words the
 * definition declares were written before any bookmark this store minted. A
 * bookmark a host restored carries no mint mark; its own record vouches for it.
 */
function citedBookmark(bookmark: HeldBookmark | undefined, landedBy: string | undefined): string | undefined {
  if (bookmark?.mintedAt === undefined) return bookmark?.commitId;
  const madeAfter = landedBy === undefined || bookmark.mintedAt >= numberOf(COMMIT_ID_PREFIX, landedBy);
  return madeAfter ? undefined : bookmark.commitId;
}
