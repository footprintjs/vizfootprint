import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { PublicationScope } from '../../publicationScope.js';
import { stampCause } from '../../stampCause.js';
import { windowScope } from '../../viewWindow.js';
import { SORT_FIELD, sortScope } from '../../viewSort.js';
import { LAYOUT_SOURCE_META, LAYOUT_VALUE_MAX } from '../../namespaces.js';
import { LAYOUT_VIEW_PREFIX } from '../../../branches/index.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { noteFoldCommits } from '../navigation/lineage.js';
import { nextId } from '../changes/id.js';
import { reject } from '../changes/refusal.js';

/**
 * LY-1 — land ONE cause-tagged layout commit under `layout:${scope}`.
 * `field` = the arrangement prop (`preset`/`order`/`focus`), `value` = its
 * plain-string value; both are INERT display state (R12 — recorded, folded,
 * never dispatched on). Parent is the CURSOR, so setting a layout from a
 * past cursor branches (R8 branch-on-act) and each path keeps its OWN
 * arrangement. Non-filtering by construction: the commit's key is inert in
 * `src/branches/fold.keyOf`, and `rebuildFold` routes it into
 * `activeLayouts`, never `activeFilters`.
 */
export function doLayoutNote(session: LiveSession,
  viewId: string,
  field: string | undefined,
  value: string | undefined,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): DispatchResult {
  return withPublication(session, 'navigate', (publication) => {
    const scope = viewId.slice(LAYOUT_VIEW_PREFIX.length);
    if (scope.length === 0) {
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', 'a layout navigate needs a scope — use "layout:dashboard", not bare "layout:"', viewId), as);
    }
    // the window scope is reserved: a window has ONE door and ONE judge (`doWindow`, `../../windowAsk.ts`)
    if (scope.startsWith(windowScope(''))) {
      const named = scope.slice(windowScope('').length);
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', `the "${windowScope('')}" layout scope is reserved for a view's window: set it with navigate on the view ("${named}") with window: { x?, y? }`, viewId), as);
    }
    // a sort scope's `sort` prop is reserved: a sort has ONE door and ONE judge (`doSort`, `../../sortAsk.ts`).
    // Any other prop under the scope is the plain layout note it always was (an older log may hold one)
    if (scope.startsWith(sortScope('')) && field === SORT_FIELD) {
      const named = scope.slice(sortScope('').length);
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', `the "${SORT_FIELD}" prop of a "${sortScope('')}" layout scope is reserved for a view's sort: set it with navigate on the view ("${named}") with sort: [{ field, dir }]`, viewId), as);
    }
    if (typeof field !== 'string' || field.trim().length === 0) {
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', `a layout navigate on "${viewId}" needs a field naming the arrangement prop (e.g. preset / order / focus)`, viewId), as);
    }
    if (typeof value !== 'string') {
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', `a layout navigate on "${viewId}" needs a plain-string value for "${field}"`, field), as);
    }
    if (value.length > LAYOUT_VALUE_MAX) {
      return reject(session, 'navigate', intent, session.gapLedger.file('guard-failed', 'navigate', `layout value too long (max ${LAYOUT_VALUE_MAX} chars)`, field), as);
    }
    return landLayoutNote(session, publication, viewId, scope, field, value, cause, as, intent, correlationId, agentCall, approved);
  });
}

/** Land one judged layout note and fold it live — the half of {@link doLayoutNote} after its guards, shared with {@link doWindow}. */
export function landLayoutNote(session: LiveSession,
  publication: PublicationScope,
  viewId: string,
  scope: string,
  field: string,
  value: string,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): Extract<DispatchResult, { ok: true }> {
  const stamped = stampCause(cause, 'navigate', as);
  publication.judged();
  const { record } = publication.commit({
    ...(agentCall !== undefined ? { agentCall } : {}),
    ...approvalOf(approved),
    id: nextId(session),
    parent: session._cursor, // R8 branch-on-act: a layout set from a past cursor branches too
    ...(correlationId !== undefined ? { correlationId } : {}),
    viewId,
    actorMeta: LAYOUT_SOURCE_META, // constant per source — WHO acted lives in the cause
    kind: 'point',
    field,
    value,
    cause: stamped,
  });
  session.landed(record);
  const current = session.activeLayouts.get(scope) ?? {};
  session.activeLayouts.set(scope, Object.freeze({ ...current, [field]: value }));
  noteFoldCommits(session, session.activeLayoutCommits, scope, [field], record.id); // R4

  return { ok: true, verb: 'navigate', intent, navigatedTo: viewId, commit: record };
}
