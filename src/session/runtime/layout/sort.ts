import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { NO_COMMIT_TO_APPROVE, type Approved } from '../../approvedAct.js';
import { windowScope } from '../../viewWindow.js';
import { SORT_FIELD, encodeSort, sortLayoutId, sortScope } from '../../viewSort.js';
import { judgeSortAsk, type SortContext } from '../../sortAsk.js';
import { LAYOUT_VALUE_MAX } from '../../namespaces.js';
import { LAYOUT_VIEW_PREFIX } from '../../../branches/index.js';
import type { ColumnFacet, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { holdsView } from '../read/views.js';
import { missingView, reject } from '../changes/refusal.js';
import { landLayoutNote } from './land.js';

/**
 * A view's SORT (`../../viewSort.ts`): judge the ask (`../../sortAsk.ts`) against the
 * view's table, and land the whole order as the view's layout note through
 * {@link landLayoutNote}, as {@link doWindow} lands a window — the layout's
 * own landing, so the record, the fold, undo and the branch rule are the
 * layout's. It filters nothing.
 */
export async function doSort(session: LiveSession,
  viewId: string,
  ask: unknown,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  asOf?: string,
  approved?: Approved,
): Promise<DispatchResult> {
  const refuse = (detail: string, target: string): DispatchResult => reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', detail, target), as);
  const readAt = session._cursor; // the position this act reads; its landing opens a publication only after the reads
  if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) return refuse(`a sort belongs to a declared view; "${viewId}" is a layout scope`, viewId);
  if (!holdsView(session, viewId)) return reject(session, 'navigate', intent, missingView(session, 'navigate', viewId), as);
  if (session.runtime.views.get(viewId) === undefined) return refuse(`a sort belongs to a view, not to the layer "${viewId}"`, viewId);
  const cols = await effectiveColumnsOf(session, session.defaultTable);
  if ('rejected' in cols) return reject(session, 'navigate', intent, session.gapLedger.file('needs-backend-data', 'navigate', cols.rejected, viewId), as);
  const judged = judgeSortAsk(ask, sortContextOf(session, viewId, session.runtime.encoding.facetsOf(session.defaultTable, cols)));
  if ('refusal' in judged) return refuse(judged.refusal, judged.target);
  // the position it read (and a named one) is judged again here, with nothing awaited before the commit
  const moved = heldGuard(session, 'navigate', viewId, asOf, readAt, intent, as);
  if (moved !== null) return moved;
  // read the stored sort only now, after the last await, so a clear is judged against the fold the commit lands on
  const stored = session.activeLayouts.get(sortScope(viewId))?.[SORT_FIELD];
  const encoded = encodeSort(judged.sort);
  // the order the view already has (a clear of no sort, or an undo or bring-over of the sort in force) changes
  // nothing, so it lands nothing — the answer of a navigate without a sort
  if (stored === encoded || (judged.sort.length === 0 && stored === undefined)) {
    if (approved !== undefined) return refuse(NO_COMMIT_TO_APPROVE(judged.sort.length === 0 ? 'clearing a sort that is not set' : 'a sort the view already has'), viewId);
    session._currentView = viewId;
    return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
  }
  if (encoded.length > LAYOUT_VALUE_MAX) return refuse(`this sort is too long to record (more than ${LAYOUT_VALUE_MAX} characters with its column names)`, viewId);
  const landed = withPublication(session, 'navigate', (publication) => landLayoutNote(session, publication, sortLayoutId(viewId), sortScope(viewId), SORT_FIELD, encoded, cause, as, intent, correlationId, agentCall, approved));
  session._currentView = viewId;
  return { ...landed, navigatedTo: viewId };
}

/**
 * The layout fold as `overview().layouts` serves it: every scope and prop,
 * cloned, except what a view serves typed — a window scope, and a sort
 * scope's `sort` prop (`views[].window`, `views[].sort`). Any other prop
 * under a sort scope (an older log's free-form note) is served as it always
 * was; a sort scope left with no other prop is not listed.
 */
export function layoutsServed(session: LiveSession): Record<string, Record<string, string>> {
  const served: Record<string, Record<string, string>> = {};
  for (const [scope, props] of session.activeLayouts.entries()) {
    if (scope.startsWith(windowScope(''))) continue;
    const kept = Object.entries(props).filter(([prop]) => !(scope.startsWith(sortScope('')) && prop === SORT_FIELD));
    if (kept.length > 0) served[scope] = Object.fromEntries(kept);
  }
  return served;
}

/** What the sort judge is told about a view (`../../sortAsk.ts`): whether it is layered, the chart kind it declares, and its table's columns' types. */
export function sortContextOf(session: LiveSession, viewId: string, facets: readonly ColumnFacet[]): SortContext {
  const view = session.runtime.views.get(viewId);
  return {
    viewId,
    ...(view?.layers !== undefined ? { layered: true } : {}),
    ...(view?.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
    typeOf: (field) => facets.find((f) => f.field === field)?.type,
  };
}
