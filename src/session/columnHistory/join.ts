import { buildDashboard } from '../../def/buildDashboard.js';
import type { Calculation } from '../../def/builtin/calculations.js';
import type { DashboardDef, RestorableSaved } from '../../def/types.js';
import { PICTURE_ID_PREFIX } from '../../def/recordIds.js';
import type { Cause } from '../../cause/index.js';
import { openOrderedHistory, type Checkpoint, type OrderedHistory } from '../orderedHistory/journal.js';
import { bookmarkCounter, commitCounter, savedCounter, type NativeNavigation } from '../orderedHistory/recording.js';
import type { StreamIdentity } from '../orderedHistory/types.js';
import { joinedReceiver, type JoinedReceiver, type JoinedReader } from './joinReceiver.js';
import { canAllocate, canReserveCommits, canRestoreRecordIds } from './allocation.js';
import { captureCheckpoint, reopenNative } from './checkpoint.js';
import type { OrdinaryApplication } from '../orderedHistory/reader.js';
import { historyReaderKey } from '../orderedHistory/readerKey.js';
import { ownContinuity, unavailable, type ColumnHistoryReader, type JoinCustody } from './continuity.js';
import { joinProfile } from './joinProfile.js';
import { vouchRowsFixed } from '../names/hostDoor.js';
import { copyData, MAX_HISTORY, MAX_ROWS, requireProof } from './profile.js';

export interface JoinHost extends ColumnHistoryReader, JoinCustody {
  /** What the page brings, as it does to `buildDashboard`: the joined table is grouped by `groupBy`. */
  readonly analyses: readonly Calculation[];
}

export interface JoinExtension {
  readonly definition: DashboardDef;
  readonly dataRevision: string;
  readonly expectedSource: string;
}

const built = (def: DashboardDef, {analyses}: JoinHost) => buildDashboard(def, {analyses});
const user: Cause = Object.freeze({ requestedBy:'user', computedBy:'user' });
const agent: Cause = Object.freeze({ requestedBy:'agent', computedBy:'agent' });

function ownJoin(profile: ReturnType<typeof joinProfile>, history: OrderedHistory, host: JoinHost,
  joined?: {readonly reader: JoinedReader; readonly isCurrent: () => boolean}) {
  const { hasApplied, mayCreatePage, cutStamp, withAuthority } = host;
  requireProof(typeof hasApplied === 'function' && typeof mayCreatePage === 'function' && typeof cutStamp === 'function' && typeof withAuthority === 'function');
  const owner = ownContinuity(profile.proof, history, host, {hasApplied, mayCreatePage, cutStamp, withAuthority});
  const session = history.session;
  const native = session as typeof session & NativeNavigation;
  const canAppend = () => history.complete && history.length < MAX_HISTORY;
  const runNative = <T>(effect: () => T | Promise<T>) =>
    owner.run(() => !joined || joined.isCurrent() ? effect() : unavailable);
  const runCommit = <T>(effect: () => Promise<T>) =>
    runNative(async () => canAppend() && canAllocate(native[commitCounter]) ? structuredClone(await effect()) : unavailable);
  const addition = profile.addition;
  const ordinary = owner.readerDoor;
  const reader = joined ? {
    qualify: () => owner.run(() => joined.reader.qualify()),
    issue: () => owner.run(() => joined.reader.issue()),
    page: (id: string) => owner.run(() => joined.reader.page(id)),
    accept: (id: string) => owner.run(() => joined.reader.accept(id)),
  } : ordinary;
  function stage({definition, dataRevision, expectedSource}: JoinExtension, inboxId?: string) {
    const target = joinProfile(definition);
    requireProof(!addition && target.addition && target.prefix === profile.prefix);
    return owner.stage(target.proof, () => built(target.def, host), dataRevision, expectedSource, inboxId);
  }


  return Object.freeze({
    select(field: string, value: string | number | boolean | null) {
      requireProof(profile.original.columns.includes(field) &&
        (value === null || typeof value === 'boolean' || typeof value === 'number' ||
          (typeof value === 'string' && value.length <= 4096)));
      const detached = copyData(value);
      return runCommit(() => session.dispatch({verb:'select', viewId:profile.original.view, field, value:detached, cause:user}));
    },
    seek(commitId: string) {
      return runNative(() => canAppend() ? structuredClone(session.seek(commitId, 'user')) : unavailable);
    },
    bookmark(name: string) {
      return runNative(() => canAppend() && canAllocate(native[bookmarkCounter]) && session.bookmarks().length < MAX_ROWS
        ? structuredClone(session.bookmark(name)) : unavailable);
    },
    restoreSaved(list: readonly RestorableSaved[]) {
      const detached = copyData(list) as unknown as readonly RestorableSaved[];
      return runNative(() => !addition && Array.isArray(detached) && session.saved().length + detached.length <= MAX_ROWS &&
        canReserveCommits(native[commitCounter], detached) && canRestoreRecordIds(PICTURE_ID_PREFIX, native[savedCounter], detached)
        ? native.restoreSaved(detached) : unavailable);
    },
    forgetSaved(name: string) {
      return runNative(() => !addition ? session.forgetSaved(name) : unavailable);
    },
    analyze() {
      // the join profile fixed this table, not the caller: the door vouches for it (the table only, `../names/hostDoor.ts`)
      return addition ? runCommit(() => session.dispatch(vouchRowsFixed({
        verb:'analyze', analysisId:addition.analysisId, table:addition.table.table, cause:agent,
      }))) : Promise.resolve(unavailable);
    },
    brush(field: string, range: readonly [number, number]) {
      if (!addition || !addition.table.columns.includes(field)) return Promise.resolve(unavailable);
      const detached = copyData(range);
      requireProof(Array.isArray(detached) && detached.length === 2 &&
        typeof detached[0] === 'number' && typeof detached[1] === 'number' && detached[0] <= detached[1]);
      const bounds: [number, number] = [detached[0], detached[1]];
      return runCommit(() => session.dispatch({verb:'filter', viewId:addition.layerView, field, range:bounds, cause:user}));
    },
    rows(table: string) {
      const admitted = table === profile.original.table ? profile.original : table === addition?.table.table ? addition.table : undefined;
      return runNative(async () => admitted ? structuredClone(await session.viewQuery({
        table, viewId:null, columns:admitted.columns, limit:admitted.rows.length,
      })) : unavailable);
    },
    ...reader,
    applyPending(id: string, apply: (delivery: Readonly<OrdinaryApplication>) => Promise<boolean>) {
      return runNative(async () => {
        const delivery = joined ? joined.reader.pendingApplication(id) : owner.pendingApplication(id);
        return delivery && await apply(delivery) === true ? 'applied' as const : unavailable;
      });
    },
    checkpoint: () => owner.checkpoint(joined?.isCurrent),
    stage(input: JoinExtension) { return stage(input); },
    stageOmission(input: JoinExtension, inboxId: string) {
      requireProof(typeof inboxId === 'string' && inboxId.length > 0 && inboxId.length <= 256);
      return stage(input, inboxId);
    },
    publish: owner.publish,
  });
}

/** A detached source and the exact genesis coordinates for conditional host enrollment. */
export async function prepareJoinSource(definition: DashboardDef, identity: StreamIdentity,
  reader: string, revision: string) {
  const profile = joinProfile(definition);
  requireProof(!profile.addition);
  const history = openOrderedHistory(buildDashboard(profile.def).createSession(), identity);
  return {checkpoint: await captureCheckpoint(profile.proof, history),
    readerKey: historyReaderKey(history, reader, revision)};
}

/** Local opt-in owner. The host must retain exclusive custody of its reader and durable publication. */
export function openJoinHistory(definition: DashboardDef, identity: StreamIdentity, host: JoinHost) {
  const profile = joinProfile(definition);
  requireProof(!profile.addition);
  return ownJoin(profile, openOrderedHistory(built(profile.def, host).createSession(), identity), host);
}

export async function reopenJoinHistory(definition: DashboardDef, identity: StreamIdentity, host: JoinHost, capsule: Checkpoint, expectedReaderKey?: string,
  moved?: 'moved') {
  const profile = joinProfile(definition);
  const detachedIdentity = Object.freeze(copyData(identity)) as unknown as StreamIdentity;
  const history = await reopenNative(profile.proof, built(profile.def, host), detachedIdentity, capsule, moved);
  if (expectedReaderKey !== undefined) {
    const grant = host.current();
    requireProof(grant && historyReaderKey(history, grant.reader, grant.revision) === expectedReaderKey);
  }
  return ownJoin(profile, history, host);
}

/** The host opens the native capsule selected by its exact durable join transition. */
export function reopenJoinWithOmission(definition: DashboardDef, identity: StreamIdentity, host: JoinHost,
  capsule: Checkpoint, receiver: JoinedReceiver, moved?: 'moved') {
  const {custody, consumer, current, currentCheckpoint} = receiver;
  const {transitionId} = custody.transition;
  const endpoint = consumer.receiver;
  const {body,sha256} = capsule;
  // The host orders checkpoint replacement with calls under withAuthority.
  const isCurrent = () => {
    try {
      return currentCheckpoint(transitionId,endpoint) === sha256;
    } catch {
      return false;
    }
  };
  return host.withAuthority(async () => {
    requireProof(isCurrent());
    const profile = joinProfile(definition);
    requireProof(profile.addition);
    const detachedIdentity = Object.freeze(copyData(identity)) as unknown as StreamIdentity;
    const history = await reopenNative(profile.proof, built(profile.def, host), detachedIdentity, {body,sha256}, moved);
    requireProof(custody.transition.transitionId === transitionId && consumer.receiver === endpoint &&
      isCurrent());
    const reader = joinedReceiver(history, host, {custody,consumer,current}, isCurrent);
    return ownJoin(profile, history, host, {reader,isCurrent});
  });
}
