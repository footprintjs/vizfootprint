import type { OrderedHistory } from './journal.js';
import type { ReaderStore } from './readerStore.js';
import type { HistoryGrant, Act, OrdinaryRecovery } from './reader/contracts.js';
import type { Consumer, ValueOmissionConsumer } from './receivers.js';
import { openReader } from './reader/delivery.js';
import { HISTORY_READER_FORMATS, OMISSION_READER_FORMATS } from './versionRefusal.js';
import type { ValueOmissionGrant } from './valueOmission/projection.js';
import type { OmissionJoinCustody } from './valueOmission/joinAdmission.js';
export type { HistoryGrant, OrdinaryReaderCut, OrdinaryRecovery } from './reader/contracts.js';

export type { OrdinaryApplication, ReaderState, ReaderStore, ReaderTransaction } from './readerStore.js';

export function openHistoryReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  filter?: { readonly revision: string; isOwn(act: Readonly<Act>): boolean }, consumer?: Consumer) {
  return openReader(HISTORY_READER_FORMATS, history, store, current, filter, consumer).reader;
}

/** Standalone enrollment on an exact native history. A new partition starts at genesis. */
export function openValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer) {
  return openReader(OMISSION_READER_FORMATS, history, store, current, undefined, consumer, undefined, undefined, true).reader;
}

// Called inside the verified join owner's host gate after durable publication.
export function openJoinedValueOmissionReader(history: OrderedHistory, store: ReaderStore,
  current: () => ValueOmissionGrant | undefined, consumer: ValueOmissionConsumer, custody: OmissionJoinCustody, recovery: OrdinaryRecovery) {
  const {reader, pendingApplication} = openReader(OMISSION_READER_FORMATS, history, store, current, undefined, consumer, recovery, custody);
  return {...reader, pendingApplication};
}

/** Trusted host enrollment. The ordinary reader's public shape stays the same. */
export function openOrdinaryCutReader(history: OrderedHistory, store: ReaderStore, current: () => HistoryGrant | undefined,
  recovery?: OrdinaryRecovery) {
  return openReader(HISTORY_READER_FORMATS, history, store, current, undefined, undefined, recovery);
}
