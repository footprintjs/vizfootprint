import { buildDashboard, type Dashboard } from '../../def/buildDashboard.js';
import type { DashboardDef, RestorableBookmark, RestorableSaved } from '../../def/types.js';
import { BOOKMARK_ID_PREFIX, PICTURE_ID_PREFIX } from '../../def/recordIds.js';
import { bookmarkCounter, commitCounter, savedCounter, type NativeNavigation } from '../orderedHistory/recording.js';
import { canAllocate, canReserveCommits, canRestoreRecordIds } from './allocation.js';
import { mayPublishColumn } from './publishChart.js';
import type { Cause } from '../../cause/index.js';
import { stableJson } from '../../def/revision.js';
import { openOrderedHistory, type Checkpoint, type OrderedHistory } from '../orderedHistory/journal.js';
import { historyReaderKey, openOrdinaryCutReader, type HistoryGrant, type OrdinaryReaderCut, type ReaderStore } from '../orderedHistory/reader.js';
import type { StreamIdentity } from '../orderedHistory/types.js';
import { captureColumnCheckpoint, reopenNative, stageNativeSuccessor } from './checkpoint.js';
import { copyData, fixedInlineProfile, MAX_HISTORY, MAX_ROWS, requireProof, verifyAddedColumn, type AddedCell, type FixedProfile } from './profile.js';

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

export interface ColumnHistoryExtension {
  readonly definition: DashboardDef;
  readonly column: string;
  readonly cells: readonly AddedCell[];
  readonly dataRevision: string;
  readonly expectedSource: string;
}

declare const ticketBrand: unique symbol;
export interface ColumnHistoryTicket { readonly [ticketBrand]: true }

const unavailable = Object.freeze({ status: 'unavailable' } as const);
const uncertain = Object.freeze({ status: 'uncertain' } as const);
const published = Object.freeze({ status: 'published' } as const);

function ownedHistory(profile: FixedProfile, dashboard: Dashboard, history: OrderedHistory, options: ColumnHistoryReader) {
  const { store, current } = options;
  const initial = current();
  requireProof(initial && typeof initial.allows === 'function' && initial.proofIdentity);
  const grant: HistoryGrant = Object.freeze({
    session: history.session, reader: initial.reader, revision: initial.revision,
    proofIdentity: initial.proofIdentity, allows: initial.allows,
  });
  let retired = false;
  let tail: Promise<void> = Promise.resolve();
  const plans = new WeakMap<ColumnHistoryTicket, ColumnHistoryPublication>();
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
  const run = <T>(effect: () => T | Promise<T>): Promise<T | typeof unavailable> =>
    gate(() => activeGrant() ? effect() : unavailable);
  const { reader, cut } = openOrdinaryCutReader(history, store, activeGrant);

  async function liveCut() {
    if (history.length > MAX_HISTORY || !activeGrant()) return undefined;
    try {
      const before = cut();
      if (!before) return undefined;
      const checkpoint = await captureColumnCheckpoint(profile, history);
      const after = cut();
      return after && stableJson(before) === stableJson(after) ? { reader: after, checkpoint } : undefined;
    } catch {
      return undefined;
    }
  }

  const native = history.session as typeof history.session & NativeNavigation;
  const canAppend = () => history.complete && history.length < MAX_HISTORY;
  const fits = (count: number, added: number) => count + added <= MAX_ROWS;
  function restoreBookmarks(list: readonly RestorableBookmark[]) {
    const detached = copyData(list) as unknown as readonly RestorableBookmark[];
    return run(() => {
      const existing = dashboard.bookmarks();
      return Array.isArray(detached) && fits(existing.length, detached.length) &&
        canRestoreRecordIds(BOOKMARK_ID_PREFIX, native[bookmarkCounter], detached)
        ? native.restoreBookmarks(detached) : unavailable;
    });
  }
  function restoreSaved(list: readonly RestorableSaved[], restore: Dashboard['restoreSaved']) {
    const detached = copyData(list) as unknown as readonly RestorableSaved[];
    return run(() => {
      const existing = dashboard.saved();
      return Array.isArray(detached) && fits(existing.length, detached.length) &&
        canReserveCommits(native[commitCounter], detached) &&
        canRestoreRecordIds(PICTURE_ID_PREFIX, native[savedCounter], detached)
        ? restore(detached) : unavailable;
    });
  }

  return Object.freeze({
    /** Only plain human selections enter this first fixed-inline profile. */
    select(field: string, value: string | number | boolean | null) {
      requireProof(profile.columns.includes(field) &&
        (value === null || typeof value === 'boolean' || typeof value === 'number' ||
          (typeof value === 'string' && value.length <= 4096)));
      const detached = copyData(value);
      const cause: Cause = { requestedBy: 'user', computedBy: 'user' };
      return run(async () => canAppend() && canAllocate(native[commitCounter]) ? structuredClone(await history.session.dispatch({
        verb: 'select', viewId: profile.view, field, value: detached, cause,
      })) : unavailable);
    },
    bookmark(name: string) {
      return run(() => canAppend() && canAllocate(native[bookmarkCounter]) && fits(dashboard.bookmarks().length, 1)
        ? structuredClone(history.session.bookmark(name)) : unavailable);
    },
    // Both opt-in routes bind restored bookmarks to the one owned commit log.
    restoreDashboardBookmarks: restoreBookmarks,
    restoreSessionBookmarks: restoreBookmarks,
    restoreDashboardSaved(list: readonly RestorableSaved[]) {
      return restoreSaved(list, incoming => dashboard.restoreSaved(incoming));
    },
    restoreSaved(list: readonly RestorableSaved[]) {
      return restoreSaved(list, incoming => native.restoreSaved(incoming));
    },
    forgetSaved(name: string) {
      return run(() => history.session.forgetSaved(name));
    },
    rows() {
      return run(async () => structuredClone(await history.session.viewQuery({
        table: profile.table, viewId: null, columns: profile.columns, limit: profile.rows.length,
      })));
    },
    qualify() {
      return run(() => reader.qualify());
    },
    issue() {
      return run(() => reader.issue());
    },
    page(id: string) {
      return run(() => reader.page(id));
    },
    accept(id: string) {
      return run(() => reader.accept(id));
    },
    checkpoint() {
      return run(async () => {
        const checkpoint = await captureColumnCheckpoint(profile, history);
        return activeGrant() ? checkpoint : unavailable;
      });
    },
    stage(input: ColumnHistoryExtension) {
      const target = fixedInlineProfile(input.definition);
      const cells = copyData(input.cells) as unknown as readonly AddedCell[];
      const { column, dataRevision, expectedSource } = input;
      requireProof(typeof column === 'string' && typeof dataRevision === 'string' && dataRevision.length > 0 &&
        dataRevision.length <= 256 && dataRevision !== history.identity.dataRevision &&
        typeof expectedSource === 'string' && expectedSource.length > 0 && expectedSource.length <= 256);
      verifyAddedColumn(profile, target, column, cells);
      return run(async () => {
        const original = await liveCut();
        if (!original) return unavailable;
        const identity = Object.freeze({ ...history.identity, dataRevision });
        const staged = await stageNativeSuccessor(profile, target, buildDashboard(target.def), identity, history, original.checkpoint);
        if (!activeGrant()) return unavailable;
        const { reader: name, revision, position, anchor } = original.reader;
        const ticket = Object.freeze({}) as ColumnHistoryTicket;
        plans.set(ticket, Object.freeze({
          expectedSource, sourceCheckpoint: original.checkpoint, sourceReader: original.reader,
          target: Object.freeze({ identity, checkpoint: staged.checkpoint,
            readerKey: historyReaderKey(staged.successor, name, revision), position, anchor }),
        }));
        return ticket;
      });
    },
    /** The host owns the atomic pointer/reader/inbox/authority write and its acknowledgement. */
    publish(ticket: ColumnHistoryTicket, commit: (plan: ColumnHistoryPublication) => Promise<'committed' | 'refused'>) {
      return run(async () => {
        const plan = plans.get(ticket);
        if (!plan) return unavailable;
        plans.delete(ticket);
        const live = await liveCut();
        const permitted = await mayPublishColumn({
          checkpointMatches: live?.checkpoint.sha256 === plan.sourceCheckpoint.sha256,
          readerMatches: live !== undefined && stableJson(live.reader) === stableJson(plan.sourceReader),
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
  });
}

/** Creates a native fixed-inline dashboard with one owned session and no escaped writers. */
export function openColumnHistory(definition: DashboardDef, identity: StreamIdentity, options: ColumnHistoryReader) {
  const profile = fixedInlineProfile(definition);
  const dashboard = buildDashboard(profile.def);
  return ownedHistory(profile, dashboard, openOrderedHistory(dashboard.createSession(), identity), options);
}

/** The capsule and expected digest must come from the host's trusted durable serving pointer. */
export async function reopenColumnHistory(definition: DashboardDef, identity: StreamIdentity, options: ColumnHistoryReader, capsule: Checkpoint) {
  const profile = fixedInlineProfile(definition);
  const dashboard = buildDashboard(profile.def);
  const detachedIdentity = Object.freeze(copyData(identity)) as unknown as StreamIdentity;
  return ownedHistory(profile, dashboard, await reopenNative(profile, dashboard, detachedIdentity, capsule), options);
}
