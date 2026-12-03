import { buildDashboard, type Dashboard } from '../../def/buildDashboard.js';
import type { DashboardDef, RestorableBookmark, RestorableSaved } from '../../def/types.js';
import { BOOKMARK_ID_PREFIX, PICTURE_ID_PREFIX } from '../../def/recordIds.js';
import { bookmarkCounter, commitCounter, savedCounter, type NativeNavigation } from '../orderedHistory/recording.js';
import { canAllocate, canReserveCommits, canRestoreRecordIds } from './allocation.js';
import type { Cause } from '../../cause/index.js';
import { openOrderedHistory, type Checkpoint, type OrderedHistory } from '../orderedHistory/journal.js';
import type { StreamIdentity } from '../orderedHistory/types.js';
import { refuseMisplacedStatement, refuseStatementOnNewHistory, statementIn, type EarlierReaderRecords,
  type EarlierReaderRecordsStatement } from '../orderedHistory/readerRecords.js';
import { inlineCheckpointProfile, reopenNative } from './checkpoint.js';
import { ownContinuity, unavailable, type ColumnHistoryReader, type ColumnHistoryPublication, type ColumnHistoryTicket } from './continuity.js';
import { copyData, fixedInlineProfile, MAX_HISTORY, MAX_ROWS, requireProof, verifyAddedColumn, type AddedCell, type FixedProfile } from './profile.js';

export type { ColumnHistoryReader, ColumnHistoryPublication, ColumnHistoryTicket } from './continuity.js';

export interface ColumnHistoryExtension {
  readonly definition: DashboardDef;
  readonly column: string;
  readonly cells: readonly AddedCell[];
  readonly dataRevision: string;
  readonly expectedSource: string;
}

function ownedHistory(profile: FixedProfile, dashboard: Dashboard, history: OrderedHistory, options: ColumnHistoryReader) {
  const owner = ownContinuity(inlineCheckpointProfile(profile), history, options);
  const { run } = owner;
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
    ...owner.readerDoor,
    stage(input: ColumnHistoryExtension) {
      const target = fixedInlineProfile(input.definition);
      const cells = copyData(input.cells) as unknown as readonly AddedCell[];
      const { column, dataRevision, expectedSource } = input;
      requireProof(typeof column === 'string');
      verifyAddedColumn(profile, target, column, cells);
      return owner.stage(inlineCheckpointProfile(target), () => buildDashboard(target.def), dataRevision, expectedSource);
    },
    publish(ticket: ColumnHistoryTicket, commit: (plan: ColumnHistoryPublication) => Promise<'committed' | 'refused'>) {
      return owner.publish(ticket, commit);
    },
  });
}

/** Creates a native fixed-inline dashboard with one owned session and no escaped writers. */
export function openColumnHistory(definition: DashboardDef, identity: StreamIdentity, options: ColumnHistoryReader) {
  refuseStatementOnNewHistory(options, 'The reader options of `openColumnHistory` are');
  const profile = fixedInlineProfile(definition);
  const dashboard = buildDashboard(profile.def);
  return ownedHistory(profile, dashboard, openOrderedHistory(dashboard.createSession(), identity), options);
}

/**
 * The capsule and expected digest must come from the host's trusted durable serving pointer.
 * `restored` carries the one statement a checkpoint written before this release's reader keys needs.
 */
export async function reopenColumnHistory(definition: DashboardDef, identity: StreamIdentity, options: ColumnHistoryReader, capsule: Checkpoint,
  restored?: EarlierReaderRecordsStatement) {
  refuseMisplacedStatement(options);
  const statement = statementIn(restored, 'The last argument of `reopenColumnHistory` is') as EarlierReaderRecords | undefined;
  const profile = fixedInlineProfile(definition);
  const dashboard = buildDashboard(profile.def);
  const detachedIdentity = Object.freeze(copyData(identity)) as unknown as StreamIdentity;
  return ownedHistory(profile, dashboard, await reopenNative(inlineCheckpointProfile(profile), dashboard, detachedIdentity, capsule,
    statement), options);
}
