import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { stampCause } from '../../stampCause.js';
import { ANNOTATION_FIELD } from '../../namespaces.js';
import { ANNOTATION_VIEW_PREFIX } from '../../../branches/index.js';
import type { DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { nextId } from '../changes/id.js';

export function doAnnotate(session: LiveSession,
  target: string,
  note: string,
  cause: Cause,
  as: Actor | undefined,
  intent: DispatchResult['intent'],
  correlationId: string | undefined,
  agentCall?: AgentCallIdentity,
  approved?: Approved,
): DispatchResult {
  return withPublication(session, 'annotate', (publication) => {
    // An annotation is an INERT note (R12): stored as commit data, never parsed.
    // Its `field` names WHAT it annotates (a commit id, a view, a column) — so a
    // note on a selection commit is a SAVED SELECTION the log can find again.
    const stamped = stampCause(cause, 'annotate', as);
    publication.judged();
    const viewId = `${ANNOTATION_VIEW_PREFIX}${stamped.requestedBy}`; // single-sourced wire prefix (BR-1)
    const { record } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor, // R8 branch-on-act: an annotation from a past cursor branches too
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId,
      actorMeta: { actor: stamped.requestedBy },
      kind: 'point',
      field: target.length > 0 ? target : ANNOTATION_FIELD,
      value: note,
      cause: stamped,
    });
    session.landed(record);

    return { ok: true, verb: 'annotate', intent, commit: record, annotated: { target, note } };
  });
}
