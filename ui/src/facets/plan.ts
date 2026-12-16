import { missingPosition } from '../charts/positions/missing.js';
import { cellOf, compareSortValues, type Row } from 'vizfootprint/data';
import { frameDomains, groupValueOf, MAX_FACETS, type FacetDecl, type ViewEncodingDecl } from 'vizfootprint/def';
import { wholeViewWindow, type ViewQueryResult } from 'vizfootprint/session';
import { FRAME_ROW_LIMIT } from '../adapter/frame.js';
import type { RenderEncodings } from '../contract/types.js';
import { numberText } from '../primitives/amount.js';

type Window = Extract<ViewQueryResult, { ok: true }>;
type Frame = ReturnType<typeof frameDomains>;
export interface FacetCell {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly Row[];
  readonly frame: Frame;
}
export type GridPlan =
  | { readonly cells: readonly FacetCell[]; readonly key: string }
  | { readonly message: string };

interface Group {
  id: string;
  name: string;
  value: unknown;
  rows: Row[];
}

export const INCOMPLETE_WINDOW =
  'The facet input is incomplete or out of date. Request complete, permitted rows at the current position and data version.';
export const INCOMPLETE_MEMBERSHIP = 'Only observed groups are shown. Facet group membership is incomplete.';

export function completeFacetWindow(
  w: ViewQueryResult,
  cursor: string | null,
  version: string | null,
  fields: readonly string[],
): w is Window {
  return (
    w.ok &&
    w.cursor === cursor &&
    w.version === version &&
    wholeViewWindow(w, FRAME_ROW_LIMIT) &&
    (w.count === 0 || fields.every((field) => w.columns.includes(field)))
  );
}

/** Shared and independent describe panels. The axes inside one cell still use the ordinary frame fold. */
function pointFrame(rows: readonly Row[], enc: RenderEncodings, frame: ViewEncodingDecl['frame']): Frame {
  const placed = rows.filter(row => Number.isFinite(cellOf(row, enc.x!)) && Number.isFinite(cellOf(row, enc.y!)));
  const axis = (field: string) => ({ type: 'number' as const, values: placed.map((r) => cellOf(r, field)) });
  return frameDomains([{ layerId: 'points', chartKind: 'point', channels: { x: axis(enc.x!), y: axis(enc.y!) } }], {
    x: { mode: 'shared', basis: 'rows' },
    y: { mode: 'shared', basis: 'rows' },
    ...frame,
  });
}

export function planGrid(
  facet: FacetDecl,
  enc: RenderEncodings,
  declaration: ViewEncodingDecl['frame'],
  cursor: string | null,
  version: string | null,
  visible: ViewQueryResult,
  universe?: ViewQueryResult,
): GridPlan {
  const field = enc.facet,
    x = enc.x,
    y = enc.y;
  if (!field || !x || !y) return { message: 'Bind a facet field and both point axes to draw this grid.' };
  if (
    !completeFacetWindow(visible, cursor, version, [field, x, y]) ||
    (universe !== undefined && !completeFacetWindow(universe, cursor, version, [field]))
  ) {
    return { message: INCOMPLETE_WINDOW };
  }
  for (const axis of ['x', 'y'] as const) {
    const policy = declaration?.[axis];
    if (policy && (policy.mode !== 'shared' || policy.basis !== 'rows')) {
      return {
        message:
          'This point grid needs axes based on the visible rows. Choose a row-based frame for the faceted view.',
      };
    }
  }
  const groups = new Map<string, Group>();
  for (const row of (universe ?? visible).rows) {
    const group = groupValueOf(cellOf(row, field));
    if (group.kind !== 'group')
      return { message: 'A row has no usable discrete facet value. Choose a field with a group for every row.' };
    if (!groups.has(group.id))
      groups.set(group.id, { id: group.id, name: group.name, value: group.value, rows: [] });
  }
  // Positional tables already have version-local row IDs. Give the mark those exact IDs in a
  // private drawing column, without shadowing a real column or changing a source row.
  let keyField = visible.key;
  if (keyField === undefined) {
    const columns = new Set(visible.columns);
    keyField = '$facetRowId';
    while (columns.has(keyField)) keyField += '_';
  }
  for (const [index, row] of visible.rows.entries()) {
    const key = groupValueOf(cellOf(row, field));
    const group = key.kind === 'group' && groups.get(key.id);
    if (!group)
      return { message: 'The visible rows and permitted facet groups disagree. Refresh both reads together.' };
    if ([cellOf(row, x), cellOf(row, y)].some(value => !missingPosition(value) && !Number.isFinite(value))) {
      return { message: 'The point grid needs a finite number on both axes for every visible row.' };
    }
    group.rows.push(visible.key === undefined ? { ...row, [keyField]: visible.rowIds[index] } : row);
  }
  if (groups.size > MAX_FACETS)
    return {
      message: `These rows have ${numberText(groups.size)} facet groups. The grid can draw at most ${MAX_FACETS}. Choose a field with fewer groups.`,
    };
  if (groups.size === 0)
    return {
      message: universe
        ? 'No facet groups in the permitted rows.'
        : 'No groups were observed. Facet group membership is incomplete.',
    };
  const sorted = [...groups.values()].sort((a, b) =>
    compareSortValues(a.value, b.value, { dir: 'asc', absent: 'last' }),
  );
  // Label every type on a mixed-name grid so a literal '1 (number)' cannot impersonate another panel.
  const showTypes = new Set(sorted.map((group) => group.name)).size !== sorted.length;
  const common = pointFrame(visible.rows, enc, declaration);
  return {
    key: keyField,
    cells: sorted.map((g) => {
      const independent = facet.scales?.x === 'independent' || facet.scales?.y === 'independent';
      const local = independent ? pointFrame(g.rows, enc, declaration) : common;
      const frame = { ...common };
      for (const axis of ['x', 'y'] as const) {
        if (facet.scales?.[axis] !== 'independent') continue;
        if (local[axis]) frame[axis] = local[axis];
        else delete frame[axis];
      }
      const type = g.value instanceof Date ? 'date' : typeof g.value;
      return { id: g.id, label: showTypes ? `${g.name} (${type})` : g.name, rows: g.rows, frame };
    }),
  };
}
