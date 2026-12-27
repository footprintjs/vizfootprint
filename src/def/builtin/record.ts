import { deepFreeze } from '../../detach/deepFreeze.js';
import type { BuiltinAnalysisContext } from './context.js';
import { kindOf } from './kinds/index.js';
import type { BuiltinAnalysisDecl } from './names.js';
import { BuiltinAnalysisError, validateBuiltinAnalysis } from './validate.js';

/**
 * The record with what this dashboard settles for it written in, so the commit says it
 * and a session saved today replays the same.
 *
 * - The relation a rollup follows, where it did not say and only one points at its
 *   table. `by` only NAMES a declared relation: a replay finds it among the
 *   dashboard's own, or files a gap.
 * - The table its column is written into, where an ACT brings the record, it names none
 *   and the dashboard declares no table `data` (`./context.ts` · `unnamedTable`). No other
 *   record is given one: it is the bytes it always was.
 *
 * What is written goes last, and `by` whoever wrote it. Two records are one declaration
 * when their text is the same (`../../session/runtime/analysis/declaration.ts`), so a
 * definition that starts to say `by` still declares what its saved sessions ran.
 */
export function settledRecord(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): BuiltinAnalysisDecl {
  return kindOf(decl).settled?.(decl, context) ?? decl;
}

/** Throw a {@link BuiltinAnalysisError} with every problem of a malformed record, before anything less specific is thrown further in. */
export function judgeRecord(decl: unknown): void {
  const problems: string[] = [];
  validateBuiltinAnalysis(decl, 'builtin analysis', problems);
  if (problems.length > 0) throw new BuiltinAnalysisError(problems);
}

/**
 * A record DETACHED from whoever handed it in: judged first (the judge never
 * runs a getter), then copied with `structuredClone` and frozen to the bottom.
 * The copy is the declaration in force — what the analysis is built from, what
 * every commit of it carries and what a replay rebuilds — so a caller that
 * keeps its object and changes it afterwards (a keyed column's `values`, a
 * receipt's `parameters`) changes nothing any act ran or any commit says.
 */
export function detachedRecord(decl: BuiltinAnalysisDecl): BuiltinAnalysisDecl {
  judgeRecord(decl);
  let copy: BuiltinAnalysisDecl;
  try {
    copy = structuredClone(decl);
  } catch (error) {
    throw new BuiltinAnalysisError([`builtin analysis cannot be copied as data: ${String(error)}`]);
  }
  return deepFreeze(copy);
}
