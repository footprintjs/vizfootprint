import type { Actor } from '../../../cause/index.js';
import { recordById, recordCount } from '../../../log/recordIndex.js';
import type { CommitRecord } from '../../../log/index.js';
import type { DispatchAction } from '../../types.js';
import type { InteractionSession } from '../../contract.js';
import type { Entry, UndoWitness } from '../types.js';
import { equalRange, matchesUndo, undoPrefix } from './proof.js';

export type UndoOperation = Readonly<{
  session: InteractionSession;
  actor: Actor;
  ref: string;
  position: number;
  priorWitness: string;
  prefix: NonNullable<ReturnType<typeof undoPrefix>>;
}>;

const operations = new WeakMap<DispatchAction, UndoOperation>();

/** Eligibility changes only the proof. Ordinary dispatch retains the existing result. */
export function dispatchNativeUndo<T>(
  session: InteractionSession, rows: readonly Entry[] | undefined, action: DispatchAction,
  ref: string | null, cursor: string | null, actor: Actor, invoke: () => Promise<T>,
): Promise<T> {
  if (!rows || ref === null || action.verb !== 'filter') return invoke();
  const prefix = undoPrefix(rows, rows.length, id => recordById(session.log, id));
  const tail = rows.at(-1);
  if (!prefix || !tail || cursor !== prefix.via.id || action.cause.revertOf !== prefix.original.id ||
      action.viewId !== prefix.original.viewId || action.field !== prefix.original.field ||
      !equalRange(action.range, prefix.prior.value)) return invoke();
  operations.set(action, { session, actor, ref, position: rows.length, priorWitness: tail.witness, prefix });
  return useNativeUndo(action, invoke);
}

async function useNativeUndo<T>(action: DispatchAction, invoke: () => Promise<T>): Promise<T> {
  try { return await invoke(); } finally { operations.delete(action); }
}

export function takeNativeUndo(session: InteractionSession, action: DispatchAction): UndoOperation | undefined {
  const operation = operations.get(action);
  if (operation?.session !== session) return;
  operations.delete(action);
  return operation;
}

export function samePrefix(rows: readonly Entry[], operation: UndoOperation): boolean {
  return rows.length === operation.position && rows.at(-1)?.witness === operation.priorWitness;
}

export function witnessAtAppend(
  session: InteractionSession, rows: readonly Entry[], commits: number, record: CommitRecord,
  operation: UndoOperation, attachedRef: string | null, tip: string | undefined,
): UndoWitness | undefined {
  if (operation.session !== session || attachedRef !== operation.ref || tip !== operation.prefix.via.id ||
      !samePrefix(rows, operation) || recordCount(session.log) !== commits + 1 ||
      recordById(session.log, record.id) !== record || record.cause.replayed ||
      record.cause.requestedBy !== operation.actor || record.cause.computedBy !== operation.actor ||
      !matchesUndo(record, operation.prefix)) return;
  return { target: operation.prefix.target.id, targetWitness: operation.prefix.target.witness, ref: operation.ref };
}
