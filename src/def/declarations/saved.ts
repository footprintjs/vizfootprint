import type { Actor } from '../../cause/index.js';

/** One condition of a saved selection: which chart, which field, which test on the value. One per view — a picture names a view once. */
export interface SavedClause {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'match' | 'cell' | 'neighbourhood';
  /** The column (a two-column kind's joint label — the pair rides `fields`). */
  readonly field: string;
  /** The two-column kinds only: a cell's axes, a neighbourhood's two endpoint columns. */
  readonly fields?: readonly [string, string];
  /**
   * JSON-safe: a point's value, an interval's bounds, a match body
   * `{ values, exclude? }`, a cell's two sides, a neighbourhood's whole walk
   * `{ seed, derivation, hops, to?, ids }` — which is what lets applying the
   * picture RE-ASK the walk over today's rows rather than replay yesterday's
   * answer, and re-ask the walk it RECORDED (a picture saved with a path
   * re-walks a path — `../../session/wire.ts`, `walkAsked`).
   */
  readonly value: unknown;
}

/**
 * A SAVED SELECTION IS SAVED LOGIC: the whole picture a person had filtered
 * to, written as data — one condition per view — plus who saved it, when, and
 * the data version it was made on. It lives BESIDE the commit log, never in
 * it: naming a picture is not an act on the data, so it lands nothing on the
 * rail. Applying it is the act: one ordinary select or filter commit per
 * condition, all under one cause ("applied saved selection <name>") and one
 * correlation id, on any branch, after a fresh start, on refreshed rows —
 * each condition is evaluated against whatever rows are there now. `from` is
 * provenance (the commits the conditions were named from), never identity.
 */
export interface SavedSelection {
  /** The store's own short id (`p1`, `p2`, …) — the IDENTITY: what a note's words link, so a rename never breaks a link. */
  readonly id: string;
  readonly name: string;
  readonly conditions: readonly SavedClause[];
  /** Who saved it — the CREATOR, never restamped. */
  readonly by: Actor;
  /** ISO time it was saved — CREATION, never restamped (which is why the list's order is stable). */
  readonly at: string;
  /** Who last renamed it, when anyone has. */
  readonly editedBy?: Actor;
  /** ISO time of that rename. */
  readonly editedAt?: string;
  /** The default table and its data version when it was saved — so a list can say "saved on version 3, applied on version 5". */
  readonly on?: { readonly table: string; readonly version: string | null };
  readonly from?: readonly string[];
}

/** A saved selection as a HOST hands it back (`restoreSaved`): the whole record, its id optional — a store with room for it keeps the id, otherwise the store names it and says so. */
export type RestorableSaved = Omit<SavedSelection, 'id'> & { readonly id?: string };

/**
 * A BOOKMARK IS A NAME ON A MOMENT — a place in the history you want to come
 * back to: the name, the commit it marks, a description, who made it and when.
 * Several bookmarks may sit on one commit; a name points at one moment. A
 * bookmark lives BESIDE the log, never in it: bookmarking lands no commit and
 * starts no branch, saves no state, and a bookmark stays valid on every branch
 * that runs through its commit. Present mode walks the bookmarked moments;
 * seeking a bookmark seeks its commit.
 */
export interface Bookmark {
  /** The store's own short id (`b1`, `b2`, …) — the IDENTITY: what a note's words link, so a rename never breaks a link. */
  readonly id: string;
  readonly name: string;
  readonly commitId: string;
  /** Words for the list — why this moment matters. Inert data, never parsed. */
  readonly description?: string;
  /** Who made the bookmark — the CREATOR, never restamped. */
  readonly by: Actor;
  /** ISO time it was made — CREATION, never restamped (which is why the list's order is stable). */
  readonly at: string;
  /** Who last renamed it or changed its words, when anyone has. */
  readonly editedBy?: Actor;
  /** ISO time of that change. */
  readonly editedAt?: string;
}

/** A bookmark as a HOST hands it back (`restoreBookmarks`): the whole record, its id optional — a store with room for it keeps the id, otherwise the store names it and says so. */
export type RestorableBookmark = Omit<Bookmark, 'id'> & { readonly id?: string };

/** The store: the bookmarks in the order they were made (a mutable list the session's doors write). */
export interface BookmarkStore {
  readonly list: Bookmark[];
  /**
   * The highest number this store has ever handed out (`b7` ⇒ 7). It only
   * goes UP: forgetting a bookmark does not free its number, so a note written at
   * another moment in the history can never be silently re-pointed at a
   * different moment. Restoring raises it too, so a host's `b7` is safe after
   * a restart. Lives on the STORE because the store outlives every session.
   */
  minted: number;
}

/**
 * The commit-id counter. Lives on the dashboard runtime beside the saved and
 * bookmark stores, and for exactly the same reason: those records name commit
 * ids and are shared by every session, so a commit id must be unique per
 * DASHBOARD. A session's own log therefore has gaps in its numbering (session
 * A holds `s1, s3`; session B holds `s2, s4`) — nothing reads an id as a
 * position, so a gap costs nothing. See src/log/README.md, "Law 2".
 */
export interface CommitIdStore {
  /** The highest number this dashboard has ever handed out (`s7` ⇒ 7). It only goes UP. */
  minted: number;
}

/** The store: the saved selections in the order they were saved (a mutable list the session's doors write). */
export interface SavedStore {
  readonly list: SavedSelection[];
  /** The highest number this store has ever handed out (`p7` ⇒ 7) — see {@link BookmarkStore.minted}: a freed number never comes back. */
  minted: number;
}

/**
 * What putting records back did: the names restored, the ones refused with a
 * sentence, and the ones the store had to NAME ITSELF — a record that carried
 * no id, or one whose id another record already holds. An id is never quietly
 * overwritten: if it changed, it is on this list.
 */
export interface RestoreResult {
  readonly restored: readonly string[];
  readonly refused: readonly { readonly name: string; readonly rejected: string }[];
  readonly reidentified: readonly { readonly name: string; readonly id: string; readonly was?: string }[];
}
