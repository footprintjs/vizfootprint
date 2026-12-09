import type { RECEIVER_FORMATS } from '../formatNames.js';
import type { ReaderStore } from './readerStore.js';

/** Opt-in from a host that knows its receiving consumer's wire format and the version of it that consumer decodes. */
interface OrderedReceiver {
  /** Identity of the authenticated receiving connection for this open. */
  readonly receiver: object;
  /** Current compatible connection for this reader's route, or undefined when unadmitted. */
  currentReceiver(): object | undefined;
  /** Durable receiving-inbox evidence for this reader, exact delivery ID and complete bytes. */
  hasApplied(id: string, body: string): boolean;
  /** Admit only this receiver's store when it orders generation replacement with durable acceptance.
   * Complete any required legacy cutover before returning true: nothing may still be in flight on the
   * ordinary route when this returns true.
   *
   * Why: a delivery ID's bytes can change once, here. When a receiver is upgraded over a waiting
   * ordinary page that its inbox does not hold, the page is made again for the receiver's format under
   * the same delivery ID, so the bytes for that ID differ from the bytes the ordinary route would have
   * carried. An inbox that already holds the ordinary bytes finishes them through `accept`; in that one
   * case the receiver has applied a page in the ordinary shape, which it received before the upgrade.
   *
   * A host that breaks the rule sees this: ordinary bytes for that ID arrive after the upgrade, an inbox
   * that keeps the first body per ID drops the made-again bytes as a duplicate, `accept` stays
   * `unavailable`, and the reader waits at that ID for good, because it accepts only when the inbox
   * holds the bytes `page(id)` serves. The way out is the host's: make the inbox hold those bytes for
   * that ID in place of the ordinary ones. They hold acts the receiver has already applied in the
   * ordinary shape, so only a receiver that applies acts by act ID can take them again; for any other
   * receiver there is no way out short of a fresh enrollment, a new partition on an empty inbox read
   * from the start of the history. */
  openPartition(legacyKey: string, newKey: string, servingStore: ReaderStore): boolean;
}
export interface NativeMatchConsumer extends OrderedReceiver {
  readonly format: 'native-match';
  readonly version: (typeof RECEIVER_FORMATS)['native-match'];
}
/** A fresh binding and inbox for one native undo wire format. It never transfers legacy state. */
export interface NativeUndoConsumer extends OrderedReceiver {
  readonly format: 'native-undo';
  readonly version: (typeof RECEIVER_FORMATS)['native-undo'];
}
/** Independent link-capable partition. Its host never transfers ordinary or match state. */
export interface NativeLinkConsumer extends OrderedReceiver {
  readonly format: 'native-link';
  readonly version: (typeof RECEIVER_FORMATS)['native-link'];
}
export type Consumer = NativeMatchConsumer | NativeUndoConsumer | NativeLinkConsumer;
export interface ValueOmissionConsumer extends OrderedReceiver {
  readonly format: 'value-omission';
  readonly version: (typeof RECEIVER_FORMATS)['value-omission'];
  /** Durable inbox identity. Replacing the current connection does not replace its inbox. */
  readonly inboxId: string;
}
export type ServingConsumer = Consumer | ValueOmissionConsumer;
