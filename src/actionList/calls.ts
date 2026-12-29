/**
 * WHOSE COMMIT IS THIS? Every call of the list carries a name, and each commit that the call lands says that name back
 * (`CommitRecord.agentCall`). So nobody has to guess, also when a person clicks while a call is at work. The page gives each
 * call a name of its own: one that comes in by the door of Viz under the name of an open call counts as that call.
 */
import type { AgentCallIdentity, CommitRecord } from '../log/index.js';
import type { OwnStep } from './types.js';

type Landing = Pick<OwnStep, 'landed'>;

const keyOf = ({ toolCallId, runId }: AgentCallIdentity): string => JSON.stringify([toolCallId, runId]);

export class OpenCalls {
  readonly #steps = new Map<string, Landing>();

  /** `false` when a call of this name is at work already: two of them could not be told apart. */
  begin(identity: AgentCallIdentity, step: Landing): boolean {
    if (this.#steps.has(keyOf(identity))) return false;
    this.#steps.set(keyOf(identity), step);
    return true;
  }

  end(identity: AgentCallIdentity): void {
    this.#steps.delete(keyOf(identity));
  }

  /** The step that this commit belongs to, while it is at work. */
  stepOf({ agentCall }: Pick<CommitRecord, 'agentCall'>): Landing | undefined {
    return agentCall && this.#steps.get(keyOf(agentCall));
  }
}
