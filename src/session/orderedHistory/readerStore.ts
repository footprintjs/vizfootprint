import type { ACTS_RECORDS } from '../formatNames.js';
import type { OmissionSpan } from './valueOmission/projection.js';

export type ReversalSpan = { fromAnchor: string; throughAnchor: string };
export type Disclosure = { reversal?: ReversalSpan; undo?: ReversalSpan; link?: ReversalSpan; omission?: OmissionSpan };
export type Page = { id: string; from: number; through: number; body: string } & Disclosure;
export type Window = { binding: string; cut: number; witness: string; verified: number; denied: boolean; issued?: string; pending?: Page };
export type Position = { position: number; anchor: string; omissionInbox?: string; omissionBinding?: string; omissionTransition?: string };
export type AcceptedApplication = { readonly id: string; readonly body: string };
export type Acceptance = Position & {from: number; binding: string; ordinaryApplication?: OrdinaryApplication; undoApplication?: AcceptedApplication;
  linkApplication?: AcceptedApplication; omissionApplication?: AcceptedApplication} & Disclosure;
export type ReaderState = Position & { window?: Window };
export interface ReaderTransaction {
  read(): ReaderState | undefined;
  write(state: ReaderState): void;
  accepted(delivery: string): Acceptance | undefined;
  rememberAcceptance(delivery: string, receipt: Acceptance): void;
}
export interface ReaderStore {
  /** What this store's records were written as. The host writes the name and the number itself,
   * because they describe its stored data and not the release it runs. A reader refuses any other declaration. */
  readonly holds: typeof ACTS_RECORDS;
  /** Linearizable per key. On error roll back. Commit durably before returning. */
  transaction<T>(key: string, apply: (transaction: ReaderTransaction) => T): T;
}

export type OrdinarySpan = Readonly<{
  key: string; id: string; from: number; through: number; fromAnchor: string; anchor: string;
}>;
export type OrdinaryApplication = OrdinarySpan & Readonly<{ body: string }>;
