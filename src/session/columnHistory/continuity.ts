import type { Dashboard } from '../../def/buildDashboard.js';
import { stableJson } from '../../def/revision.js';
import type { Checkpoint, OrderedHistory } from '../orderedHistory/journal.js';
import { historyReaderKey } from '../orderedHistory/readerKey.js';
import { openOrdinaryCutReader, type HistoryGrant, type OrdinaryReaderCut, type OrdinaryRecovery, type ReaderStore } from '../orderedHistory/reader.js';
import type { StreamIdentity } from '../orderedHistory/types.js';
import type { OmissionJoinTransition } from '../orderedHistory/valueOmission/joinAdmission.js';
import { captureCheckpoint, stageNativeSuccessor, type CheckpointProfile } from './checkpoint.js';
import { mayPublishColumn } from './publishChart.js';
import { MAX_HISTORY, requireProof } from './profile.js';

export interface ColumnHistoryReader {
  readonly store: ReaderStore;
  /** A stable host-owned descriptor. Changing it requires reopening the owner. */
  readonly current: () => (Omit<HistoryGrant, 'session' | 'discloseSamePageReversal'> & { readonly proofIdentity: string }) | undefined;
}

export interface ColumnHistoryPublication {
  /** Trusted host pointer to the source checkpoint/epoch checked by the host transaction. */
  readonly expectedSource: string;
  readonly sourceCheckpoint: Checkpoint;
  readonly sourceReader: OrdinaryReaderCut;
  readonly target: Readonly<{
    identity: StreamIdentity;
    checkpoint: Checkpoint;
    readerKey: string;
    position: number;
    anchor: string;
  }>;
}

export interface ContinuityPublication extends ColumnHistoryPublication {
  readonly sourceStamp?: string;
  readonly transitionId?: string;
  readonly omission?: OmissionJoinTransition;
}

export interface JoinCustody extends OrdinaryRecovery {
  cutStamp(cut: OrdinaryReaderCut): string | undefined;
  /** Hold the host owner gate through the admitted operation. */
  withAuthority<T>(effect: () => T | Promise<T>): Promise<T>;
}

declare const ticketBrand: unique symbol;
export interface ColumnHistoryTicket { readonly [ticketBrand]: true }

export const unavailable = Object.freeze({ status: 'unavailable' } as const);
const uncertain = Object.freeze({ status: 'uncertain' } as const);
const published = Object.freeze({ status: 'published' } as const);

export function ownContinuity(profile: CheckpointProfile, history: OrderedHistory, options: ColumnHistoryReader,
  join?: JoinCustody) {
  const { store, current } = options;
  const initial = current();
  requireProof(initial && typeof initial.allows === 'function' && initial.proofIdentity);
  const grant: HistoryGrant = Object.freeze({
    session: history.session, reader: initial.reader, revision: initial.revision,
    proofIdentity: initial.proofIdentity, allows: initial.allows,
  });
  let retired = false;
  let tail: Promise<void> = Promise.resolve();
  const plans = new WeakMap<ColumnHistoryTicket, ContinuityPublication>();
  const activeGrant = () => {
    try {
      const live = current();
      return !retired && live === initial && live.reader === grant.reader && live.revision === grant.revision &&
        live.proofIdentity === grant.proofIdentity && live.allows === grant.allows ? grant : undefined;
    } catch {
      return undefined;
    }
  };
  const gate = <T>(effect: () => T | Promise<T>): Promise<T> => {
    const result = tail.then(effect);
    tail = result.then(() => undefined, () => undefined);
    return result;
  };
  const run = <T>(effect: () => T | Promise<T>): Promise<T | typeof unavailable> => {
    const admitted = () => activeGrant() ? effect() : unavailable;
    return gate(() => join ? join.withAuthority(admitted) : admitted());
  };
  const { reader, cut, pendingApplication } = openOrdinaryCutReader(history, store, activeGrant, join);

  async function liveCut() {
    if (history.length > MAX_HISTORY || !activeGrant()) return undefined;
    try {
      const before = cut();
      if (!before) return undefined;
      const stamp = join?.cutStamp(before);
      if (join && (!stamp || stamp.length > 4096)) return undefined;
      const checkpoint = await captureCheckpoint(profile, history);
      const after = cut();
      return after && stableJson(before) === stableJson(after) && join?.cutStamp(after) === stamp
        ? { reader: after, checkpoint, stamp } : undefined;
    } catch {
      return undefined;
    }
  }

  function checkpoint(permit?: () => boolean) {
    return run(async () => {
      if (permit && !permit()) return unavailable;
      const capsule = await captureCheckpoint(profile, history);
      return activeGrant() && (!permit || permit()) ? capsule : unavailable;
    });
  }

  const readerDoor = {
    qualify: () => run(() => reader.qualify()),
    issue: () => run(() => reader.issue()),
    page: (id: string) => run(() => reader.page(id)),
    accept: (id: string) => run(() => reader.accept(id)),
    checkpoint: () => checkpoint(),
  };

  return {
    run, readerDoor, checkpoint, pendingApplication,
    stage(target: CheckpointProfile, build: () => Dashboard, dataRevision: string, expectedSource: string, inboxId?: string) {
      requireProof(typeof dataRevision === 'string' && dataRevision.length > 0 &&
        dataRevision.length <= 256 && dataRevision !== history.identity.dataRevision &&
        typeof expectedSource === 'string' && expectedSource.length > 0 && expectedSource.length <= 256);
      return run(async () => {
        const original = await liveCut();
        if (!original || (inboxId !== undefined && (!join || original.reader.position === 0))) return unavailable;
        const identity = Object.freeze({ ...history.identity, dataRevision });
        const staged = await stageNativeSuccessor(profile, target, build(), identity, history, original.checkpoint);
        if (!activeGrant()) return unavailable;
        const { reader: name, revision, position, anchor, proofIdentity } = original.reader;
        const readerKey = historyReaderKey(staged.successor, name, revision, undefined,
          inboxId === undefined ? 'viz.acts/1' : 'viz.acts/value-omission-v1');
        const transitionId = original.stamp === undefined ? undefined : crypto.randomUUID();
        const omission = transitionId === undefined || inboxId === undefined ? undefined : Object.freeze({
          transitionId, sourceReaderKey: original.reader.key, sourceCheckpoint: original.checkpoint.sha256,
          targetReaderKey: readerKey, targetCheckpoint: staged.checkpoint.sha256, position, anchor, inboxId, proofIdentity,
        });
        const ticket = Object.freeze({}) as ColumnHistoryTicket;
        plans.set(ticket, Object.freeze({
          expectedSource, sourceCheckpoint: original.checkpoint, sourceReader: original.reader,
          ...(transitionId === undefined ? {} : { sourceStamp: original.stamp, transitionId }),
          ...(omission === undefined ? {} : { omission }),
          target: Object.freeze({ identity, checkpoint: staged.checkpoint,
            readerKey, position, anchor }),
        }));
        return ticket;
      });
    },
    /** The host owns the atomic pointer/reader/inbox/authority write and its acknowledgement. */
    publish(ticket: ColumnHistoryTicket, commit: (plan: ContinuityPublication) => Promise<'committed' | 'refused'>) {
      return run(async () => {
        const plan = plans.get(ticket);
        if (!plan) return unavailable;
        plans.delete(ticket);
        const live = await liveCut();
        const permitted = await mayPublishColumn({
          checkpointMatches: live?.checkpoint.sha256 === plan.sourceCheckpoint.sha256,
          readerMatches: live !== undefined && live.stamp === plan.sourceStamp &&
            stableJson(live.reader) === stableJson(plan.sourceReader),
        });
        // No await between the fresh authority check and entry to the host transaction.
        if (!permitted || !activeGrant()) return unavailable;
        try {
          const result = await commit(plan);
          if (result === 'refused') return unavailable;
          // A lost or malformed acknowledgement cannot leave the old local owner live.
          retired = true;
          return result === 'committed' ? published : uncertain;
        } catch {
          retired = true;
          return uncertain;
        }
      });
    },
  };
}
