import type { Actor } from '../cause/index.js';
import type { InteractionSession } from './contract.js';

/**
 * The longest policy revision a grant may carry, in UTF-16 units. The reader
 * holds the grant's revision for its whole registration and compares it on
 * every read, so the cap keeps an unbounded host string out of that loop; it
 * is never stored or served. 128 is the smallest round bound that admits this
 * library's own names: a host that passes `session.revision`
 * (`r-sha256:` and 64 hex, 73 units) as its policy revision is admitted.
 */
export const MAX_POLICY_REVISION_LENGTH = 128;

export type HistorySource = Pick<InteractionSession, 'cursor' | 'log'>;

export interface SelectionHistoryGrant<Session extends HistorySource = InteractionSession> {
  /** The exact live session to which the host grants access. */
  readonly session: Session;
  readonly revision: string;
  readonly reader: Actor;
  allows(viewId: string, field: string): boolean;
}
