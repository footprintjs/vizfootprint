import { changed } from '../../def/changeSignal.js';
import { recordCount } from '../../log/recordIndex.js';
import type { LinkDecl } from '../../links/types.js';
import type { CommitRecord } from '../../log/index.js';
import { isActor } from '../../cause/index.js';
import type { BranchRefs } from '../../branches/index.js';
import type { InteractionSession } from '../contract.js';
import type { Entry, SideAct, UndoWitness } from './types.js';

import { pathRecorder } from './pathOrigin/state.js';
import { rememberNativeLink } from './link/proof.js';
import { samePrefix, witnessAtAppend, type UndoOperation } from './undo/operation.js';

// Kept inside the session package. Only the host opens the optional journal.
interface Recording { entries: Entry[]; commits: number; imported: boolean; nativeUndo: boolean }
const active = new WeakMap<InteractionSession, Recording>();
export function complete(session: InteractionSession): boolean {
  return completeNative(session, session.log);
}
export function completeNative(session: InteractionSession, log: InteractionSession['log']): boolean {
  const r = active.get(session);
  return !!r && !r.imported && r.commits === recordCount(log);
}
export const hydrateNavigation = Symbol('hydrate ordered navigation');
export const bookmarkCounter = Symbol('dashboard bookmark allocation counter');
export const savedCounter = Symbol('dashboard saved selection allocation counter');
export const commitCounter = Symbol('dashboard commit allocation counter');
export const restoreCommitCounter = Symbol('restore dashboard commit allocation counter');
export interface NativeNavigation {
  readonly [bookmarkCounter]: number;
  readonly [commitCounter]: number;
  readonly [savedCounter]: number;
  [restoreCommitCounter](floor: number): void;
  [hydrateNavigation](refs: BranchRefs, head: string | null, cursor: string | null, bookmarkFloor: number): void;
}

export function attach(session: InteractionSession, entries: Entry[], nativeUndo: boolean): void {
  if (active.has(session)) throw new Error('ordered history already attached');
  active.set(session, { entries, commits: entries.filter(row => row.kind === 'commit').length, imported: false, nativeUndo });
}
export function undoRows(session: InteractionSession): readonly Entry[] | undefined {
  const journal = active.get(session);
  return journal?.nativeUndo && complete(session) ? journal.entries : undefined;
}
export function prepareUndoLanding(session: InteractionSession, record: CommitRecord, operation: UndoOperation | undefined,
  ref: string | null, tip: string | undefined): UndoWitness | undefined {
  if (!operation) return;
  const journal = active.get(session);
  if (journal?.nativeUndo && !journal.imported) {
    return witnessAtAppend(session, journal.entries, journal.commits, record, operation, ref, tip);
  }
}
export function landed(session: InteractionSession, record: CommitRecord, advanced: boolean | undefined,
  operation?: UndoOperation, undo?: UndoWitness): void {
  const r = active.get(session);
  if (!r) return;
  r.entries.push({
    kind: 'commit', id: record.id, witness: crypto.randomUUID(),
    ...(advanced === undefined ? {} : {routed: advanced ? 'advance' : 'start'}),
    ...(operation && undo && advanced && samePrefix(r.entries, operation) &&
      recordCount(session.log) === r.commits + 1 ? { undo } : {}),
  });
  r.commits++;
  if (record.cause.replayed) r.imported = true;
}
/** Bind the validated link to the completed journal landing before publication releases it. */
export function rememberLinkLanding(session: InteractionSession, record: CommitRecord, link: LinkDecl | null): void {
  if (link === null || !complete(session)) return;
  const entry = active.get(session)?.entries.at(-1);
  if (entry?.kind === 'commit') rememberNativeLink(session.log, entry, record, link);
}
export function side(session: InteractionSession, actor: unknown, act: SideAct, at?: string | null) {
  // Path changes matter even with journaling off. Bookmarks and refusals
  // already invalidate readers of the shared store or the gap ledger.
  if (act.kind !== 'refused' && act.kind !== 'bookmark') changed(session);
  const rows = active.get(session)?.entries;
  if (!rows) return;
  const row = { ...act, witness:crypto.randomUUID(), at: at === undefined ? session.cursor() : at, by: isActor(actor) ? actor : 'unknown', id: crypto.randomUUID() } as const;
  if ((act.kind === 'seek' || act.kind === 'switch-path') && pathRecorder(session)) Object.freeze(row);
  rows.push(row);
  return row;
}
