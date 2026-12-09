/**
 * A COMMIT AS THE AGENT READS IT. One rule, one owner: an answer the agent can
 * read says who KIND approved a commit (`approval.by`: a person, an agent, the
 * system) and never the host's label for them (`approval.approver`).
 *
 * The label is the host's. It is on the commit in the session's log, in a
 * checkpoint, and in the sentence of a `declined` gap row, all of which a host
 * reads from the session. The agent's port hands a commit out only through
 * here (`./project.ts`), and counts gaps without their sentences.
 *
 * A commit with no label is handed on as it is, the same object.
 */
import type { CommitRecord } from '../../log/index.js';

export function servedCommit<C extends Pick<CommitRecord, 'approval'>>(commit: C): C {
  const approval = commit.approval;
  if (approval?.approver === undefined) return commit;
  return { ...commit, approval: { by: approval.by } };
}
