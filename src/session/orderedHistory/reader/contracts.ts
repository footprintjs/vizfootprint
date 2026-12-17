import type { OrderedHistory } from '../journal.js';
import type { InteractionSession } from '../../contract.js';
import type { Position, OrdinaryApplication, OrdinarySpan } from '../readerStore.js';

export type Act = NonNullable<ReturnType<OrderedHistory['at']>>;
export interface HistoryGrant {
  readonly session: InteractionSession;
  /** Stable authenticated reader and immutable host policy revision. */
  readonly reader: string;
  readonly revision: string;
  /** Optional immutable identity of an equivalent authorization proof, attested by the trusted host on reopen. */
  readonly proofIdentity?: string;
  allows(act: Readonly<Act>): boolean;
  /** Permit the derived relationship between two already allowed native rows in this policy revision. */
  readonly discloseSamePageReversal?: true;
  /** Separately authorize a native undo reference between already admitted rows. */
  readonly discloseNativeUndo?: true;
}

export type OrdinaryReaderCut = Readonly<Position & { key: string; reader: string; revision: string; proofIdentity: string }>;

export interface OrdinaryRecovery {
  /** The enrolled host verifies exact application before accepting or recovering a receipt. */
  readonly hasApplied: (delivery: OrdinaryApplication) => boolean;
  /** Authoritative inbox absence before a previously issued ID can gain its first body. */
  readonly mayCreatePage: (delivery: OrdinarySpan) => boolean;
}
