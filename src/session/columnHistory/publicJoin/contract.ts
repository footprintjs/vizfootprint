import type { DashboardDef } from '../../../def/types.js';
import type { Checkpoint } from '../../orderedHistory/journal.js';
import type { OrdinaryApplication, ReaderState } from '../../orderedHistory/reader.js';
import type { StreamIdentity } from '../../orderedHistory/types.js';
import type { OmissionJoinTransition } from '../../orderedHistory/valueOmission/joinAdmission.js';
import type { ColumnHistoryPublication } from '../continuity.js';
import type { JoinHost } from '../join.js';
import type { JoinedReceiver } from '../joinReceiver.js';

export type DashboardJoinSelection = Readonly<{
  identity: StreamIdentity;
  pointer: string;
  epoch: string;
  holder: string;
  checkpoint: Checkpoint;
  readerKey: string;
  inboxId: string;
} & ({kind: 'source'} | {kind: 'successor'; transition: OmissionJoinTransition})>;

export type DashboardJoinCustody =
  | Readonly<{kind: 'unused'; stream: string}>
  | DashboardJoinSelection
  | Readonly<{kind: 'pending'; source: DashboardJoinSelection & {kind: 'source'}; transitionId: string}>;

export interface DashboardJoinGenesis {
  readonly identity: StreamIdentity;
  readonly checkpoint: Checkpoint;
  readonly readerKey: string;
  readonly inboxId: string;
}

/** Native cut and exact target state. The host persists these together with its pointer and fence. */
export interface DashboardJoinPublication extends ColumnHistoryPublication {
  readonly source: DashboardJoinSelection & {kind: 'source'};
  readonly sourceStamp: string;
  readonly transition: Readonly<OmissionJoinTransition>;
  readonly seed: Readonly<ReaderState>;
}

/** The installed host orders every callback and writer with current grant and custody. */
export interface DashboardJoinHost extends JoinHost {
  /** Verify the complete applied delivery in the selected inbox for either reader. */
  hasApplied(delivery: Readonly<OrdinaryApplication>): boolean;
  /** Undefined means unavailable. Only an authoritative unused result permits first enrollment. */
  readCustody(stream: string): DashboardJoinCustody | undefined;
  /** Stable identity of the authorized recipient/generation for this request. */
  currentRecipient(): object | undefined;
  /** Atomically claim an unused stream, reader key and inbox; install the supplied genesis. */
  claimSource(genesis: Readonly<DashboardJoinGenesis>): Promise<boolean>;
  /** Durably fence both openings before starting the exact conditional publication. */
  beginPublication(plan: DashboardJoinPublication): Promise<boolean>;
  /** Atomically compare the source and pending attempt, move the pointer, fence the old holder,
   * insert the fresh seed and reserve an inbox unused by any reader key, and record the transition.
   * Refused must exclude a late commit. */
  commitPublication(plan: DashboardJoinPublication): Promise<'committed' | 'refused'>;
  /** Check exact current custody and recipient at durable application. Compare or insert by key/ID. */
  applyPage(selection: DashboardJoinSelection, delivery: Readonly<OrdinaryApplication>): Promise<boolean>;
}

interface RespelledKeys {
  /**
   * Said once, with a checkpoint written before reader keys were spelled as this release spells them:
   * every stored reader key was respelled as the table "Stored reader keys" in CHANGELOG.md says.
   * Refused in words with any other checkpoint and any other value. The door cannot check the statement: said while
   * the reader store still has its earlier keys, it opens a source whose reader finds no position and delivers every
   * act again from the first one. See `publicJoin/README.md`.
   */
  readonly earlierReaderRecords?: 'moved';
}

interface OpenOptions {
  readonly definition: DashboardDef;
  readonly identity: StreamIdentity;
  readonly host: DashboardJoinHost;
}

export type DashboardJoinOptions = Readonly<OpenOptions & (
  | {mode: 'create-source'; inboxId: string}
  | ({mode: 'reopen-source'; checkpoint: Checkpoint} & RespelledKeys)
  | ({mode: 'reopen-successor'; checkpoint: Checkpoint; receiver: JoinedReceiver} & RespelledKeys)
)>;

export type DashboardJoinApplication = OrdinaryApplication;
export type DashboardJoinReceiver = JoinedReceiver;
