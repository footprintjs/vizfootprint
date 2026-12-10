import type { CauseSelectionSession, CommitInput, CommitRecord } from './log.js';
import type { CauseClause } from '../selection/index.js';

export interface NativeAppendGuard {
  prepare(): boolean;
  current(record: CommitRecord): boolean;
  appended(record: CommitRecord): void;
}

type Append = (input: CommitInput, guard: NativeAppendGuard) => { record: CommitRecord; clause: CauseClause; cleared?: readonly CauseClause[] };
const guards = new WeakMap<CommitInput, NativeAppendGuard>();
const writers = new WeakMap<CauseSelectionSession, Append>();

export class NativeAppendRefused extends Error {}

export function registerGuardedWriter(log: CauseSelectionSession, append: Append): void {
  writers.set(log, append);
}

/** The protected point writer binds the guard to one private native input. */
export function guardNativeAppend(input: CommitInput, guard: NativeAppendGuard): CommitInput {
  guards.set(input, guard);
  return input;
}

export function commitForPublication(log: CauseSelectionSession, input: CommitInput) {
  const guard = guards.get(input);
  if (!guard) return log.commit(input, { deferPublication: true });
  guards.delete(input);
  const append = writers.get(log);
  if (!append) throw new NativeAppendRefused();
  return append(input, guard);
}
