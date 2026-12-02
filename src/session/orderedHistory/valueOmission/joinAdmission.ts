import type { OrderedHistory } from '../journal.js';
import type { ReaderState } from '../reader.js';

/** Produced by the verified native join owner and durably published by its host. */
export interface OmissionJoinTransition {
  readonly transitionId: string;
  readonly sourceReaderKey: string;
  readonly sourceCheckpoint: string;
  readonly targetReaderKey: string;
  readonly targetCheckpoint: string;
  readonly position: number;
  readonly anchor: string;
  readonly inboxId: string;
  readonly proofIdentity: string;
}

export interface OmissionJoinCustody {
  readonly transition: Readonly<OmissionJoinTransition>;
  /** Under the host authority gate, read the exact committed transition for the
   * active successor, holder, admitted recipient/grant and conditionally new
   * inbox. A descendant checkpoint must still belong to this transition.
   * No publication, stale owner, crossed evidence or uncertainty means undefined. */
  readCurrent(transitionId: string, receiver: object): OmissionJoinTransition | undefined;
}

/** State inserted by the guarded publication transaction for an absent key/inbox. */
export function omissionJoinSeed(transition: OmissionJoinTransition): ReaderState {
  return {
    position: transition.position, anchor: transition.anchor, omissionInbox: transition.inboxId,
    omissionBinding: 'attested:' + transition.proofIdentity, omissionTransition: transition.transitionId,
  };
}

type JoinView = Pick<OrderedHistory, 'identity' | 'lineage' | 'length' | 'witness'>;

function sourceMatches(sourceKey: string, view: JoinView, reader: string): boolean {
  const source = JSON.parse(sourceKey);
  return Array.isArray(source) && source.length === 9 && source[0] === 'viz.acts/1' &&
    source[1] === view.identity.stream && source[2] === view.identity.generation && source[3] === view.lineage &&
    typeof source[4] === 'string' && typeof source[5] === 'string' && source[5] !== view.identity.dataRevision &&
    source[6] === reader && typeof source[7] === 'string' && source[8] === null;
}

function coordinates(t: OmissionJoinTransition) {
  return [t.transitionId, t.sourceReaderKey, t.sourceCheckpoint, t.targetReaderKey, t.targetCheckpoint,
    t.position, t.anchor, t.inboxId, t.proofIdentity];
}

export function bindOmissionJoin(custody: OmissionJoinCustody, view: JoinView, targetKey: string,
  reader: string, proofIdentity: string | undefined, inboxId: string, receiver: object | undefined) {
  try {
    const transition = custody.transition;
    const { transitionId, position, anchor, sourceReaderKey, sourceCheckpoint, targetCheckpoint } = transition;
    const digest = /^[0-9a-f]{64}$/u;
    if (!receiver || typeof transitionId !== 'string' || !transitionId || transitionId.length > 256 ||
        !Number.isSafeInteger(position) || position <= 0 || position > view.length || !anchor || view.witness(position) !== anchor ||
        transition.targetReaderKey !== targetKey || transition.inboxId !== inboxId || transition.proofIdentity !== proofIdentity ||
        typeof sourceReaderKey !== 'string' || sourceReaderKey.length > 8192 || !sourceMatches(sourceReaderKey, view, reader) ||
        typeof sourceCheckpoint !== 'string' || !digest.test(sourceCheckpoint) ||
        typeof targetCheckpoint !== 'string' || !digest.test(targetCheckpoint) || sourceCheckpoint === targetCheckpoint) return;
    const expected = coordinates(transition);
    return {
      transitionId, position,
      current() {
        const current = custody.readCurrent(transitionId, receiver);
        return current !== undefined && coordinates(current).every((piece, index) => piece === expected[index]);
      },
    };
  } catch { return undefined; }
}
