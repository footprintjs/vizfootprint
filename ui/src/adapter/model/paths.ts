import type { Actor } from 'vizfootprint/cause';

/** A branch tip in the DAG (a leaf lineage). */
export interface BranchView {
  readonly tip: string;
  readonly length: number;
  readonly actor: Actor;
  readonly active: boolean;
}

/** One NAMED path (a saved line of work — a git-style branch, in plain words). */
export interface PathView {
  readonly name: string;
  /** The last commit on this path (its tip). */
  readonly tip: string;
  /** Commits from the start of the story down to the tip. */
  readonly steps: number;
  /** The tip commit's logical timestamp — for "most recent first" ordering, not wall-clock. */
  readonly lastTs: number;
  /** True iff this is the path you are currently on. */
  readonly active: boolean;
  /**
   * TL-1: present (always `true`) only on an ARCHIVED path — hidden from the
   * default list, its steps never deleted. Absent on a visible path.
   */
  readonly archived?: true;
}

/**
 * One entry in the path journal (create/advance/switch/rename). Bookkeeping
 * records, never commits — mirrors `src/branches` RefEvent 1:1 so the poll
 * wire and the live session serialize identically.
 */
export type PathEventView =
  | { readonly type: 'create'; readonly name: string; readonly at: string; readonly auto: boolean; readonly ts: number }
  | { readonly type: 'advance'; readonly name: string; readonly at: string; readonly ts: number }
  | { readonly type: 'switch'; readonly to: string | null; readonly at: string | null; readonly ts: number }
  | { readonly type: 'rename'; readonly from: string; readonly to: string; readonly ts: number }
  // ── TL-1 lifecycle events — each carries the principal that asked for it ──
  | { readonly type: 'archive'; readonly name: string; readonly at: string; readonly by: string; readonly ts: number }
  | { readonly type: 'restore'; readonly name: string; readonly at: string; readonly by: string; readonly ts: number }
  | {
      readonly type: 'discard';
      readonly name: string;
      readonly from: string;
      readonly to: string;
      readonly kept: string;
      readonly by: string;
      readonly ts: number;
    };

/** The named-paths surface (BR-1): which path you are on (or detached), the list, the journal. */
export interface PathsView {
  /** The named path you are on, or null while detached (travelled into the past by commit id). */
  readonly current: string | null;
  /** The commit you are detached at (null when on a named path — or before any commit exists). */
  readonly detachedAt: string | null;
  /** The VISIBLE paths. Archived ones live in {@link PathsView.archivedList}. */
  readonly list: readonly PathView[];
  /**
   * TL-1: the ARCHIVED paths (hidden from `list`, never erased) — each flagged
   * `archived: true`. The PathsModal reveals them behind a "show archived"
   * toggle; the BranchMap greys their lanes.
   */
  readonly archivedList: readonly PathView[];
  /** The path journal — the ForkToast watches this for auto-forks. */
  readonly events: readonly PathEventView[];
}

/** An empty, render-safe paths surface. */
export function emptyPaths(): PathsView {
  return { current: null, detachedAt: null, list: [], archivedList: [], events: [] };
}

/** One side of a compare: how it was named, the tip it resolved to, its row count. */
export interface CompareSideView {
  readonly ref: string;
  readonly tip: string;
  /** Rows under this side's selections — null when the backend cannot count (honest, never 0-faked). */
  readonly rows: number | null;
}

/** One state entry present on exactly ONE side, in plain language. */
export interface CompareEntryView {
  readonly key: string;
  readonly kind: 'selection' | 'encoding' | 'analysis' | 'link' | 'prose';
  /** What the entry is about (a view id or an analysis id). */
  readonly label: string;
  /** The entry's value, in plain words (e.g. "price between 30 and 210"). */
  readonly detail: string;
}

/** One state entry present on BOTH sides with different values. */
export interface CompareChangeView {
  readonly key: string;
  readonly kind: 'selection' | 'encoding' | 'analysis' | 'link' | 'prose';
  readonly label: string;
  readonly a: string;
  readonly b: string;
}

/** The normalized compare result the CompareModal renders. */
export type CompareView =
  | {
      readonly ok: true;
      readonly a: CompareSideView;
      readonly b: CompareSideView;
      /** The common-ancestor commit id, or null when the two sides share no start. */
      readonly ancestor: string | null;
      readonly changed: readonly CompareChangeView[];
      readonly onlyA: readonly CompareEntryView[];
      readonly onlyB: readonly CompareEntryView[];
    }
  | { readonly ok: false; readonly reason: string };

/** A named log position: one bookmark, as the wire carries it (present mode walks these). */
export interface BookmarkView {
  /** The bookmark's own id (`b1`, …) — what a note's words link and what a badge keys on, so a rename moves nothing. Absent on a wire that predates bookmark ids. */
  readonly id?: string;
  readonly label: string;
  /** The bookmark commit (the act of naming). */
  readonly commitId: string | null;
  /** The position it names (the bookmark's parent); absent on older wires ⇒ the bookmark itself. A place in the HISTORY, never a time. */
  readonly at?: string | null;
  readonly ts: number;
  /** Who made it — the store's CREATOR stamp, projected rather than guessed at. */
  readonly by: Actor;
  /** When it was made, ISO — the store's CREATION stamp, under a name that cannot be read as {@link BookmarkView.at}, the moment it NAMES. */
  readonly madeAt: string;
}
