import type { Actor, Cause } from '../../../cause/index.js';
import type { AgentCallIdentity, CommitRecord } from '../../../log/index.js';
import { savedSources } from '../../noteCitation/saved.js';
import { approvalOf, type Approved } from '../../approvedAct.js';
import { isNoteSubject, type ProseRecord } from '../../../prose/index.js';
import { PublicationScope } from '../../publicationScope.js';
import { stampCause } from '../../stampCause.js';
import { DASHBOARD_ACTOR_META, NOTE_ACTOR_META } from '../../namespaces.js';
import { PROSE_VIEW_PREFIX } from '../../../branches/index.js';
import type { LiveSession } from '../state.js';
import { nextId } from '../changes/id.js';
import { holdsView, metaFor } from '../read/views.js';

/** Land one prose-lane commit (a slot's words, or its proposal lane) and fold it live. */
export function landProse(session: LiveSession, publication: PublicationScope, viewId: string, field: string, value: unknown, cause: Cause, as: Actor | undefined, correlationId: string | undefined, agentCall?: AgentCallIdentity, approved?: Approved): CommitRecord {
  const stamped = stampCause(cause, 'describe', as);
  publication.judged();
  // A rename is harmless. Forgetting a bookmark while viewing the past can
  // free its id for another act, so keep the original targets of this slot.
  const targets = session.recordNoteCitations && isNoteSubject(viewId) && (field === 'title' || field === 'caption')
    ? new Set((value as ProseRecord | null)?.refs?.flatMap(ref => ref.bookmark ?? [])) : undefined;
  const { record: commit } = publication.commit({
    ...(agentCall !== undefined ? { agentCall } : {}),
    ...approvalOf(approved),
    id: nextId(session),
    parent: session._cursor,
    ...(correlationId !== undefined ? { correlationId } : {}),
    viewId: `${PROSE_VIEW_PREFIX}${viewId}`,
    ...(targets && session.recordNoteGroups && savedSources(session, session.runtime.saved, value as ProseRecord | null)),
    ...(targets?.size && { bookmarkTargets: Object.fromEntries(session.runtime.bookmarks.list
      .filter(mark => targets.has(mark.id)).map(mark => [mark.id, mark.commitId])) }),
    actorMeta: holdsView(session, viewId) ? metaFor(session, viewId) : isNoteSubject(viewId) ? NOTE_ACTOR_META : DASHBOARD_ACTOR_META,
    kind: 'point',
    field,
    value,
    cause: stamped,
  });
  session.landed(commit);
  return commit;
}
