import type { Actor } from '../../../cause/index.js';
import type { AgentCallIdentity } from '../../../log/index.js';
import { rememberLinkLanding } from '../../orderedHistory/recording.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { applyLinkOverrides, edgeId, validateLinks, type LinkDecl } from '../../../links/index.js';
import { kindsIn } from '../../../def/builtin/kinds/index.js';
import { tableReachOf } from '../../../def/tableReach.js';
import { stampCause } from '../../stampCause.js';
import { linkViewId } from '../../namespaces.js';
import type { DispatchAction, DispatchResult } from '../../types.js';
import type { LiveSession } from '../state.js';
import { withPublication } from '../changes/publication.js';
import { nextId } from '../changes/id.js';
import { metaFor } from '../read/views.js';
import { reject } from '../changes/refusal.js';

// ── link (layer 4) — edit ONE edge of the graph, as a commit ───────────────────
export function doLink(session: LiveSession, action: Extract<DispatchAction, { verb: 'link' }>, as: Actor | undefined, intent: DispatchResult['intent'], agentCall?: AgentCallIdentity, approved?: Approved): DispatchResult {
  return withPublication(session, 'link', (publication) => {
    const { source, kind, target, response, mapping, channels, onClear, fold, cause, correlationId } = action;
    const id = edgeId(source, kind, target);
    // the same refusals a declared edge gets, in the same sentences (the response may be null = un-declare)
    const problems: string[] = [];
    const probe: LinkDecl = { source, kind, target, response: response ?? 'none', ...(mapping !== undefined ? { mapping } : {}), ...(channels !== undefined ? { channels } : {}), ...(onClear !== undefined ? { onClear } : {}), ...(fold !== undefined ? { fold } : {}) };
    // review finding: this call used to omit `reach`, so a runtime `link` dispatch
    // never got the reach-law refusal the SAME edge gets from the def door
    // (`validateDashboardDef`) — the "same sentences" the comment above promises
    // required it. Read off `this.runtime.def` (the ONE reader both doors share,
    // `../../../def/tableReach.ts`), not a second derivation.
    validateLinks([probe], undefined, session.runtime.links.views, problems, tableReachOf(session.runtime.def, kindsIn(session.runtime)));
    if (problems.length > 0) {
      return reject(session, 'link', intent, session.gapLedger.file('guard-failed', 'link', problems.map((p) => p.replace(/^links\[0\]/, `link ${id}`)).join('; '), id), as);
    }
    const value: LinkDecl | null = response === null ? null : probe;
    const stamped = stampCause(cause, 'link', as);
    const { record } = publication.commit({
      ...(agentCall !== undefined ? { agentCall } : {}),
      ...approvalOf(approved),
      id: nextId(session),
      parent: session._cursor,
      ...(correlationId !== undefined ? { correlationId } : {}),
      viewId: linkViewId(id),
      actorMeta: metaFor(session, source),
      kind: 'point',
      field: 'response',
      value,
      cause: stamped,
    });
    try { session.landed(record); }
    finally { rememberLinkLanding(session, record, value); }
    if (value === null) {
      session.activeLinks.delete(id);
      session.activeLinkCommits.delete(id); // R4
    } else {
      session.activeLinks.set(id, value);
      session.activeLinkCommits.set(id, record.id);
    }
    const linked = applyLinkOverrides(session.runtime.links, session.activeLinks).edges.find((e) => e.id === id);
    return { ok: true, verb: 'link', intent, commit: record, ...(linked !== undefined ? { linked } : {}) };
  });
}
