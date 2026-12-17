import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { NO_COMMIT_TO_APPROVE, type Approved } from '../../approvedAct.js';
import { WINDOW_FIELD, encodeWindow, mergeWindow, parseWindow, windowLayoutId, windowScope } from '../../viewWindow.js';
import { judgeWindowAsk, type WindowContext } from '../../windowAsk.js';
import { LAYOUT_VALUE_MAX } from '../../namespaces.js';
import { LAYOUT_VIEW_PREFIX } from '../../../branches/index.js';
import type { ColumnFacet, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { heldGuard } from '../changes/guards.js';
import { effectiveColumnsOf } from '../read/columns.js';
import { holdsView } from '../read/views.js';
import { missingView, reject } from '../changes/refusal.js';
import { resolveEncodings } from '../read/encodings.js';
import { landLayoutNote } from './land.js';

/**
 * A view's WINDOW (`../../viewWindow.ts`): judge the ask (`../../windowAsk.ts`) against
 * what the view shows now, lay it over the stored window, and land the result
 * as the view's layout note through {@link landLayoutNote} — the layout's own
 * landing, so the record, the fold and the branch rule are the layout's. It
 * filters nothing (the layout key is inert in the fold).
 */
export async function doWindow(session: LiveSession,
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
  if (viewId.startsWith(LAYOUT_VIEW_PREFIX)) return refuse(`a window belongs to a declared view; "${viewId}" is a layout scope`, viewId);
  if (!holdsView(session, viewId)) return reject(session, 'navigate', intent, missingView(session, 'navigate', viewId), as);
  if (session.runtime.views.get(viewId) === undefined) return refuse(`a window belongs to a view, not to the layer "${viewId}"`, viewId);
  const cols = await effectiveColumnsOf(session, session.defaultTable);
  if ('rejected' in cols) return reject(session, 'navigate', intent, session.gapLedger.file('needs-backend-data', 'navigate', cols.rejected, viewId), as);
  const judged = judgeWindowAsk(ask, windowContextOf(session, viewId, session.runtime.encoding.facetsOf(session.defaultTable, cols)));
  if ('refusal' in judged) return refuse(judged.refusal, judged.target);
  // the position it read (and a named one) is judged again here, with nothing awaited before the commit, as doProbe judges it
  const moved = heldGuard(session, 'navigate', viewId, asOf, readAt, intent, as);
  if (moved !== null) return moved;
  // read the stored window only now, after the last await, so the merge is over the fold the commit lands on
  const stored = session.activeLayouts.get(windowScope(viewId))?.[WINDOW_FIELD];
  const before = encodeWindow((stored === undefined ? undefined : parseWindow(stored)) ?? {});
  const encoded = encodeWindow(mergeWindow((stored === undefined ? undefined : parseWindow(stored)) ?? {}, judged.set));
  // a reset of channels that hold no window changes nothing, so it lands nothing — the answer of a navigate without a window
  if (encoded === before && Object.values(judged.set).every((entry) => entry === null)) {
    if (approved !== undefined) return refuse(NO_COMMIT_TO_APPROVE('a reset of a window that is not set'), viewId);
    session._currentView = viewId;
    return { ok: true, verb: 'navigate', intent, navigatedTo: viewId };
  }
  if (encoded.length > LAYOUT_VALUE_MAX) return refuse(`this window is too long to record (more than ${LAYOUT_VALUE_MAX} characters with its column names)`, viewId);
  const landed = withPublication(session, 'navigate', (publication) => landLayoutNote(session, publication, windowLayoutId(viewId), windowScope(viewId), WINDOW_FIELD, encoded, cause, as, intent, correlationId, agentCall, approved));
  session._currentView = viewId;
  return { ...landed, navigatedTo: viewId };
}

/** What the window judge is told about a view (`../../windowAsk.ts`): its kind, whether it is layered, what it shows, and its columns' types. */
export function windowContextOf(session: LiveSession, viewId: string, facets: readonly ColumnFacet[]): WindowContext {
  const view = session.runtime.views.get(viewId);
  return {
    viewId,
    ...(view?.encoding !== undefined ? { chartKind: view.encoding.chartKind } : {}),
    ...(view?.layers !== undefined ? { layered: true } : {}),
    bindings: windowBindings(session, viewId, facets),
    typeOf: (field) => facets.find((f) => f.field === field)?.type,
  };
}

/** What a view shows on each channel now — the bindings a window is judged and served against. */
export function windowBindings(session: LiveSession, viewId: string, facets: readonly ColumnFacet[]): Readonly<Record<string, string>> {
  return session.runtime.views.get(viewId)?.encoding !== undefined ? resolveEncodings(session, facets).get(viewId)!.bindings : session.viewEncodings(viewId);
}
