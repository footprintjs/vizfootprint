import type { OrderedHistory } from '../journal.js';
import type { ReaderState } from '../reader.js';
import { readOrdinaryKey } from '../readerKey.js';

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
  const source = readOrdinaryKey(sourceKey);
  return source !== undefined &&
    source.stream === view.identity.stream && source.generation === view.identity.generation && source.lineage === view.lineage &&
    typeof source.dashboardRevision === 'string' && typeof source.dataRevision === 'string' &&
    source.dataRevision !== view.identity.dataRevision &&
    source.reader === reader && typeof source.revision === 'string' && source.filterRevision === null;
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
