import type { ReaderStore } from './reader.js';

/** Opt-in from a host that knows its receiving consumer's wire format. */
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
  readonly format: 'native-match-v1';
}
/** A fresh binding and inbox for one native undo wire format. It never transfers legacy state. */
export interface NativeUndoConsumer extends OrderedReceiver {
  readonly format: 'native-undo-v1';
}
/** Independent link-capable partition. Its host never transfers ordinary or match state. */
export interface NativeLinkConsumer extends OrderedReceiver {
  readonly format: 'native-link-v1';
}
export type Consumer = NativeMatchConsumer | NativeUndoConsumer | NativeLinkConsumer;
export interface ValueOmissionConsumer extends OrderedReceiver {
  readonly format: 'value-omission-v1';
  /** Durable inbox identity. Replacing the current connection does not replace its inbox. */
  readonly inboxId: string;
}
export type ServingConsumer = Consumer | ValueOmissionConsumer;
