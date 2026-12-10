import { cellOf } from '../data/rowRecord.js';
import { groupValueOf } from '../encoding/groupValues.js';
import type { ViewQuery, ViewQueryResult } from './types.js';

type Window = Extract<ViewQueryResult, { ok: true }>;
type Request = Required<Pick<ViewQuery, 'table' | 'viewId' | 'limit'>> & Pick<ViewQuery, 'columns'>;
export interface ObservedFacetQuery {
  readonly window: ViewQueryResult;
}

/** A whole page at its reported cursor, including every row identity. */
export function wholeViewWindow(w: Window, limit: number): boolean {
  return (
    !w.notJudged?.length &&
    w.start === 0 &&
    w.count === w.rows.length &&
    w.count === w.rowIds.length &&
    w.count <= limit
  );
}

function groupId(row: Window['rows'][number], field: string) {
  const group = groupValueOf(cellOf(row, field));
  return group.kind === 'group' ? group.id : null;
}

type Receipt = { owner: object; matches: (window: Window) => boolean };
const pending = new WeakMap<ViewQuery, { field: string; limit: number; receipts: WeakMap<Window, Receipt> }>();
const owners = new WeakMap<ObservedFacetQuery, object>();

/**
 * Read through the host's permitted port. Only the session that actually receives this exact
 * query can attest its facet membership. A forwarded or edited window is still usable for
 * observed rows. Only groups and row identities are compared across the host handoff.
 */
export async function observeFacetQuery(
  { table, viewId, limit, columns }: Request,
  field: string,
  read: (query: ViewQuery) => ViewQueryResult | Promise<ViewQueryResult>,
): Promise<ObservedFacetQuery> {
  const query = Object.freeze({ table, viewId, limit, ...(columns && { columns: Object.freeze([...columns]) }) });
  const receipts = new WeakMap<Window, Receipt>();
  pending.set(query, { field, limit, receipts });
  try {
    const delivered = await read(query);
    if (!delivered.ok) return { window: delivered };
    const receipt = receipts.get(delivered);
    if (!receipt) return { window: delivered };
    let snapshot: Window;
    try {
      // Detach only what the host delivered. Later edits cannot change the rows used for the grid.
      snapshot = structuredClone(delivered);
    } catch {
      return { window: delivered };
    }
    const observation = { window: snapshot };
    if (receipt.matches(snapshot)) owners.set(observation, receipt.owner);
    return observation;
  } finally {
    pending.delete(query);
  }
}

/** Both completed reads carried intact facet membership from the same native session. */
export function sameFacetQueryOwner(a: ObservedFacetQuery, b: ObservedFacetQuery): boolean {
  const owner = owners.get(a);
  return owner !== undefined && owner === owners.get(b);
}

/** Internal to the native session. An ordinary query takes its usual return path. */
export function settleViewQuery(
  owner: object,
  query: ViewQuery,
  reading: Promise<ViewQueryResult>,
): Promise<ViewQueryResult> {
  const issued = pending.get(query);
  if (!issued) return reading;
  const { field, limit, receipts } = issued;
  return reading.then((w) => {
    if (
      w.ok &&
      wholeViewWindow(w, limit) &&
      (w.count === 0 || w.columns.includes(field)) &&
      (query.viewId !== null || w.clauses.length === 0)
    ) {
      const { cursor, version } = w;
      const rowIds = [...w.rowIds];
      const groups = w.rows.map((row) => groupId(row, field));
      receipts.set(w, {
        owner,
        matches: (after) =>
          after.cursor === cursor &&
          after.version === version &&
          wholeViewWindow(after, limit) &&
          after.count === rowIds.length &&
          after.rows.every((row, i) => after.rowIds[i] === rowIds[i] && groupId(row, field) === groups[i]),
      });
    }
    return w;
  });
}
