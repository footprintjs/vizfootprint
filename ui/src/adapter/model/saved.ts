import type { Actor } from 'vizfootprint/cause';
import type { SelectionView } from './selections.js';

/** One condition of a saved picture: which chart, which field, which test on the value. Shaped like a {@link SelectionView} on purpose, so the same words render it. */
export interface SavedClauseView {
  readonly viewId: string;
  readonly kind: 'point' | 'interval' | 'cell' | 'match' | 'neighbourhood';
  /** The column (a cell's joint label — the pair rides `fields`). */
  readonly field: string;
  readonly fields?: readonly [string, string];
  readonly value: unknown;
}

/**
 * A SAVED SELECTION IS SAVED LOGIC — the whole picture a person had filtered
 * to, written as data: one condition per view, plus who saved it, when, and
 * the data version it was made on. It lives BESIDE the log in the library's
 * store, and this is the store's record projected, field for field. It is NOT
 * a commit and it names no commit: `from` is provenance, never identity.
 *
 * `id` is the identity — what a note's words link — which is why renaming a
 * picture never breaks a link. Apply one with `view.applySaved(id)`.
 */
export interface SavedSelectionView {
  /** The store's own short id (`p1`, `p2`, …) — the IDENTITY a note's `@[name]` ref carries. */
  readonly id: string;
  readonly name: string;
  /** One condition per view — the LOGIC, which is the whole point of a saved selection. */
  readonly conditions: readonly SavedClauseView[];
  /** Who saved it — the CREATOR, never restamped. */
  readonly by: Actor;
  /** ISO time it was saved — CREATION, never restamped (which is why the list's order is stable under a rename). */
  readonly at: string;
  /** Who last renamed it, when anyone has. */
  readonly editedBy?: Actor;
  /** ISO time of that rename. */
  readonly editedAt?: string;
  /** The default table and its data version when it was saved — so a row can say "saved on version 3". */
  readonly on?: { readonly table: string; readonly version: string | null };
  /** PROVENANCE: the commits the conditions were named from. Never identity — a picture applied on a fresh branch names none of them. */
  readonly from?: readonly string[];
}

/** A view whose last selection was CLEARED, and what it was — an edge's `onClear` policy reads it (layer 4). */
export interface ClearedSelectionView extends SelectionView {
  /** The commit that cleared it. */
  readonly clearedBy: string;
}
