/** WHO ACTED, in the words of a list and in the words of a commit. */
import { identifier } from '../log/approval.js';
import type { Approval, CommitRecord } from '../log/index.js';
import type { Actor, ActorInput } from './types.js';

/** Who made this commit: whoever computed it did it, and `for` is who asked, where that is somebody else. */
export function actorOf({ cause: { computedBy, requestedBy }, agentCall }: Pick<CommitRecord, 'cause' | 'agentCall'>): ActorInput {
  return {
    kind: computedBy,
    ...(agentCall !== undefined && { call: agentCall.toolCallId, ...(agentCall.runId !== undefined && { run: agentCall.runId }) }),
    ...(requestedBy !== computedBy && { for: { kind: requestedBy } }),
  };
}

/** What kind of actor approved a commit. The page's own label for them stays in the log, as in every answer that an assistant reads. */
export const approverOf = ({ by }: Approval): ActorInput => ({ kind: by });

/**
 * …and who approved a step, for the commits it lands. Nobody can be recorded who is not known. A name that a commit cannot
 * hold is left out of it, and the yes still counts: the list has the whole name.
 */
export const approvalOf = ({ kind, id }: Actor): Approval | undefined =>
  kind === 'unknown' ? undefined : { by: kind, ...(identifier(id) && { approver: id }) };
