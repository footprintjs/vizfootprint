import type { RangeEnd } from 'vizfootprint/data';
import type { RenderSelection, SelectionClauseView } from '../types.js';
import { isWalk } from './walk.js';

/**
 * The consuming view's own live POINT value, as the string the `selected`
 * chart props expect — or null when it has none (no clause, a cleared clause,
 * or an interval). This is how a bar/map/table derives its selection outline
 * from the same addressable fold.
 */
export function selfSelectedValue(selection: RenderSelection): string | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'point' || own.value == null) return null;
  return String(own.value);
}

/** The consuming view's own live SET: the values it keeps or excludes. */
export interface SelfSelectedSet {
  /** The values, UNTYPED as they ride the clause (a mark compares via `String(v)` — see `markClass`); a set is never widened to strings. */
  readonly values: readonly unknown[];
  /** True when the set is an EXCLUDE (everything but these). */
  readonly exclude: boolean;
}

/**
 * The consuming view's own live selection as a SET (SET-1): a point is a
 * one-value keep-set, a match is its list and polarity, anything else (no
 * clause, cleared, an interval, a cell) is the empty keep-set. This is how a
 * bar/map/table outlines EVERY selected mark and knows whether shift-click
 * adds to a keep-set or an exclude-set — from the addressable fold, never
 * from local state.
 */
export function selfSelectedSet(selection: RenderSelection): SelfSelectedSet {
  const none: SelfSelectedSet = { values: [], exclude: false };
  if (selection.selfClauseId === null) return none;
  const own = selection.clauses.get(selection.selfClauseId);
  // a live clause of its own — cleared has ONE spelling, `null`, for every kind (src/session/README.md, beside law 6)
  if (own !== undefined && own.value !== null) return setOf(own) ?? none;
  // Layer 4 `mirror`: with no clause of its own, the view outlines the values a
  // mirror edge brings in — the union of every mirrored point/match keep-set.
  const mirrored: unknown[] = [];
  for (const [viewId, clause] of selection.clauses) {
    if (viewId === selection.selfClauseId || clause.response !== 'mirror') continue;
    const set = setOf(clause);
    if (set !== null && !set.exclude) for (const value of set.values) mirrored.push(value);
  }
  return mirrored.length > 0 ? { values: mirrored, exclude: false } : none;
}

/** A point's one value or a match's list, as a set; null for any other clause or a cleared one. */
function setOf(clause: SelectionClauseView): SelfSelectedSet | null {
  // a point's one value. A cleared point cannot reach here: the fold never lists one, and the own-clause guard above drops a `null`.
  if (clause.kind === 'point') return { values: [clause.value], exclude: false };
  // a walk is never a keep-set — not as the `neighbourhood` it was made, and not as the `match` it travelled into (`isWalk`):
  // its picture is the ego net a node-link READS (`selfSelectedNeighbourhood`), and a mirror edge outlines nothing for it
  if (clause.kind !== 'match' || clause.value === null || isWalk(clause)) return null;
  const body = clause.value as { readonly values: readonly unknown[]; readonly exclude?: boolean };
  return { values: body.values, exclude: body.exclude === true };
}

/**
 * The consuming view's own live INTERVAL value (`[lo, hi]`, numeric or ISO
 * strings) — or null when it has none (no clause, a cleared clause, or a
 * point). {@link selfSelectedValue}'s interval sibling: how a histogram
 * derives its brushed range (and its click-again-clears comparison) from the
 * same addressable fold. The single narrowing mirrors `clausePredicate`'s —
 * the wire only ever carries the session's `FilterRange` shape (file header).
 */
export function selfSelectedInterval(
  selection: RenderSelection,
): readonly [RangeEnd<number | string>, RangeEnd<number | string>] | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'interval' || own.value == null) return null;
  return own.value as readonly [RangeEnd<number | string>, RangeEnd<number | string>];
}

/** The consuming view's own live INTERVAL with the field it names. */
export interface SelfSelectedRange {
  readonly field: string;
  readonly bounds: readonly [unknown, unknown];
}

/**
 * The consuming view's own live interval AND its field — or null (no clause, a cleared clause, another
 * kind). {@link selfSelectedInterval} with the field kept, for a chart that can hold a range on more than
 * one axis (a scatter brushes x or y) or was re-encoded since: the field says which axis the range is on.
 */
export function selfSelectedRange(selection: RenderSelection): SelfSelectedRange | null {
  const bounds = selfSelectedInterval(selection);
  if (bounds === null) return null;
  return { field: selection.clauses.get(selection.selfClauseId!)!.field, bounds };
}

/** The consuming view's own live CELL: its field pair + the two sides. */
export interface SelfSelectedCell {
  readonly fields: readonly [string, string];
  /** `[x side, y side]` — each side a plain value or a `[lo, hi]` interval. */
  readonly values: readonly [unknown, unknown];
}

/**
 * The consuming view's own live CELL selection (D30) — or null when it has
 * none (no clause, a cleared cell, a non-cell clause, or a wire row that
 * lost its pair). The cell sibling of {@link selfSelectedValue} /
 * {@link selfSelectedInterval}: how a heatmap derives its selected-cell
 * outline AND its click-again-clears comparison from the addressable fold,
 * never from local state.
 */
export function selfSelectedCell(selection: RenderSelection): SelfSelectedCell | null {
  if (selection.selfClauseId === null) return null;
  const own = selection.clauses.get(selection.selfClauseId);
  if (!own || own.kind !== 'cell' || own.value == null || own.fields === undefined) return null;
  return { fields: own.fields, values: own.value as readonly [unknown, unknown] };
}
