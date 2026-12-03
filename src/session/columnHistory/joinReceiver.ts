import type { OrderedHistory } from '../orderedHistory/journal.js';
import { openJoinedValueOmissionReader, type OrdinaryRecovery, type ReaderStore } from '../orderedHistory/reader.js';
import type { ValueOmissionConsumer } from '../orderedHistory/receivers.js';
import type { OmissionJoinCustody } from '../orderedHistory/valueOmission/joinAdmission.js';
import type { ValueOmissionGrant } from '../orderedHistory/valueOmission/projection.js';
import { requireProof } from './profile.js';

export interface JoinedReceiver {
  readonly custody: OmissionJoinCustody;
  readonly consumer: ValueOmissionConsumer;
  readonly current: () => Omit<ValueOmissionGrant, 'session'> | undefined;
  /** Exact checkpoint currently selected for this recipient and durable transition. */
  currentCheckpoint(transitionId: string, receiver: object): string | undefined;
}

export type JoinedReader = ReturnType<typeof openJoinedValueOmissionReader>;

export function joinedReceiver(history: OrderedHistory, host: {readonly store: ReaderStore} & OrdinaryRecovery,
  { custody, consumer, current }: Omit<JoinedReceiver, 'currentCheckpoint'>, isCurrent: () => boolean): JoinedReader {
  const initial = current();
  requireProof(initial);
  const { reader, revision, proofIdentity, decide } = initial;
  const grant = Object.freeze({ reader, revision, proofIdentity, decide, session: history.session });
  return openJoinedValueOmissionReader(history, host.store, () => {
    const live = current();
    return live === initial && live.reader === reader && live.revision === revision &&
      live.proofIdentity === proofIdentity && live.decide === decide && isCurrent() ? grant : undefined;
  }, consumer, custody, host);
}
