import { recordCount } from '../../log/recordIndex.js';
import type { CommitRecord } from '../../log/index.js';
import { isActor } from '../../cause/index.js';
import type { BranchRefs } from '../../branches/index.js';
import type { InteractionSession } from '../session.js';
import type { Entry, SideAct } from './types.js';

// Kept inside the session package. Only the host opens the optional journal.
interface Recording { entries: Entry[]; commits: number; imported: boolean }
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

export function attach(session: InteractionSession, entries: Entry[]): void {
  if (active.has(session)) throw new Error('ordered history already attached');
  active.set(session, { entries, commits: entries.filter(row => row.kind === 'commit').length, imported: false });
}
export function landed(session: InteractionSession, record: CommitRecord, advanced: boolean | undefined): void {
  const r = active.get(session);
  if (!r) return;
  r.entries.push({
    kind: 'commit', id: record.id, witness: crypto.randomUUID(),
    ...(advanced === undefined ? {} : {routed: advanced ? 'advance' : 'start'}),
  });
  r.commits++;
  if (record.cause.replayed) r.imported = true;
}
export function side(session: InteractionSession, actor: unknown, act: SideAct, at?: string | null): void {
  const rows = active.get(session)?.entries;
  if (rows) rows.push({ ...act, witness:crypto.randomUUID(), at: at === undefined ? session.cursor() : at, by: isActor(actor) ? actor : 'unknown', id: crypto.randomUUID() });
}
