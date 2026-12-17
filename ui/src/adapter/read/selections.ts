import type { SavedSelection } from 'vizfootprint/def';
import type { ClearedSelectionView, SavedSelectionView, SavedClauseView } from '../model/saved.js';
import type { SelectionView, NarrowedAtView, TravelledAtView, RelationEndView } from '../model/selections.js';
import { reachesOf, releasedOf } from '../linkedView.js';

export function mapCleared(sels: readonly unknown[] | undefined): ClearedSelectionView[] {
  return (sels ?? []).flatMap((s) => {
    const o = s as ClearedSelectionView;
    return typeof o.clearedBy === 'string' ? [{ ...mapSelections([o])[0]!, clearedBy: o.clearedBy }] : [];
  });
}

export function mapSelections(sels: readonly unknown[] | undefined): SelectionView[] {
  return (sels ?? []).map((s) => {
    const o = s as SelectionView;
    // D30: a cell selection carries its field pair through (both sources
    // serialize the same SelectionInfo shape).
    return { viewId: o.viewId, field: o.field, kind: o.kind, value: o.value, ...(o.fields !== undefined ? { fields: o.fields } : {}), ...(typeof o.commitId === 'string' ? { commitId: o.commitId } : {}), ...narrowedForOf(o), ...travelledOf(o), ...reachesOf(o), ...releasedOf(o) };
  });
}

/** A relation end as the wire carries it — both names strings — or nothing. */
function relationEndOf(raw: unknown): RelationEndView | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { table, column } = raw as { readonly table?: unknown; readonly column?: unknown };
  return typeof table === 'string' && typeof column === 'string' ? { table, column } : undefined;
}

/**
 * The session's `travelled` word (`SelectionInfo.travelled`) — where this
 * clause reached a consumer THROUGH A DECLARED RELATION, by consumer address —
 * carried through entry by entry, each only when WHOLE (`narrowedForOf`'s
 * twin, read structurally like it): a `match` clause with a string `field` and
 * an array `values`, and a `via` whose `path` is an array of two-ended
 * relations (a hop with an end missing is no relation) and whose `rows` is a
 * number. Half an entry is no fact — a set with no field is nothing a fold
 * could judge, a path with no ends is nothing a chip could name — so it is
 * dropped rather than padded. The two labels are the entry's OPTIONAL halves
 * (the relation's on `via`, the consumer's on the entry): a string rides,
 * absent stays absent, anything else degrades to absent (a malformed label is
 * not grounds to drop the set the entry exists to carry). When
 * nothing survives the key is absent, never `{}`. Both hosts pass through
 * `mapSelections`, so both come through here.
 */
function travelledOf(o: { readonly travelled?: unknown }): { readonly travelled?: Readonly<Record<string, TravelledAtView>> } {
  const t = o.travelled;
  if (typeof t !== 'object' || t === null || Array.isArray(t)) return {};
  const out: Record<string, TravelledAtView> = {};
  for (const [address, entry] of Object.entries(t as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { clause, via, label } = entry as { readonly clause?: { readonly kind?: unknown; readonly field?: unknown; readonly values?: unknown }; readonly via?: { readonly path?: unknown; readonly label?: unknown; readonly rows?: unknown }; readonly label?: unknown };
    if (clause?.kind !== 'match' || typeof clause.field !== 'string' || !Array.isArray(clause.values)) continue; // no set to judge: dropped, never padded
    if (!Array.isArray(via?.path) || typeof via.rows !== 'number') continue;
    const path = via.path.map((hop) => {
      const h = hop as { readonly from?: unknown; readonly to?: unknown };
      const from = relationEndOf(h.from);
      const to = relationEndOf(h.to);
      return from !== undefined && to !== undefined ? { from, to } : undefined;
    });
    if (path.length === 0 || path.some((hop) => hop === undefined)) continue; // a hop with an end missing is no relation to name
    // both labels are OPTIONAL halves — the relation's on `via`, the consumer's on the entry — and each degrades to absent alone
    const relationLabel = typeof via.label === 'string' ? { label: via.label } : {};
    const consumerLabel = typeof label === 'string' ? { label } : {};
    out[address] = { clause: { kind: 'match', field: clause.field, values: clause.values as readonly unknown[] }, via: { path: path as { from: RelationEndView; to: RelationEndView }[], ...relationLabel, rows: via.rows }, ...consumerLabel };
  }
  return Object.keys(out).length > 0 ? { travelled: out } : {};
}

/**
 * The session's `narrowedFor` word (`SelectionInfo.narrowedFor`) — where this
 * clause filtered nothing, by consumer address — carried through entry by
 * entry, and each entry only when its REQUIRED half is whole: a `column` and a
 * `reason`, both strings. Half an entry is no fact (a column with no sentence
 * would make a chip say "filtered nothing" with no reason to quote), so it is
 * dropped rather than padded. `label` is the entry's OPTIONAL half
 * (`NarrowedAtView.label?`) — a string rides through, absent stays absent, and
 * anything else degrades to absent too: a malformed label is not grounds to
 * drop the column/reason the entry exists to carry. When nothing survives the
 * key is absent, never `{}`. Read structurally, as `commitId` is, so an older
 * wire (no key) yields NO key. Both hosts — `overview.activeSelections` and
 * the http `raw.activeSelections` — pass through `mapSelections`, so both
 * come through here.
 */
function narrowedForOf(o: { readonly narrowedFor?: unknown }): { readonly narrowedFor?: Readonly<Record<string, NarrowedAtView>> } {
  const n = o.narrowedFor;
  if (typeof n !== 'object' || n === null || Array.isArray(n)) return {};
  const out: Record<string, NarrowedAtView> = {};
  for (const [address, entry] of Object.entries(n as Record<string, unknown>)) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { column, reason, label } = entry as { readonly column?: unknown; readonly reason?: unknown; readonly label?: unknown };
    if (typeof column !== 'string' || typeof reason !== 'string') continue; // half an entry: dropped, never padded
    // `label` is OPTIONAL on the entry (`NarrowedAtView.label?`) — a malformed one degrades to
    // absent, the same state an undeclared label already is; it is not grounds to drop `column`/`reason`,
    // the two REQUIRED words the entry exists to carry
    const hasLabel = typeof label === 'string';
    out[address] = { column, reason, ...(hasLabel ? { label } : {}) };
  }
  return Object.keys(out).length > 0 ? { narrowedFor: out } : {};
}

export function mapSaved(list: readonly unknown[] | undefined): SavedSelectionView[] {
  return (list ?? []).flatMap((raw) => {
    const c = raw as SavedSelection | null;
    if (c === null || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.name !== 'string' || !Array.isArray(c.conditions)) return [];
    const conditions: SavedClauseView[] = c.conditions.map((k) => ({
      viewId: k.viewId,
      kind: k.kind,
      field: k.field,
      ...(k.fields !== undefined ? { fields: [k.fields[0], k.fields[1]] as const } : {}),
      value: k.value,
    }));
    return [{
      id: c.id,
      name: c.name,
      conditions,
      by: c.by,
      at: c.at,
      ...(c.editedBy !== undefined ? { editedBy: c.editedBy } : {}),
      ...(c.editedAt !== undefined ? { editedAt: c.editedAt } : {}),
      ...(c.on !== undefined ? { on: c.on } : {}),
      ...(c.from !== undefined ? { from: [...c.from] } : {}),
    }];
  });
}
