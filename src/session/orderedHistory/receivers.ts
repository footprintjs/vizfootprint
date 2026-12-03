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
   * Complete any required legacy cutover before returning true. */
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
