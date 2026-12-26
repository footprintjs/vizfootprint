import { silenceOfDecl } from '../../../data/silence.js';
import type { Measure } from '../../../derive/types.js';
import type { AbsenceDecl } from '../../types.js';
import type { BuiltinAnalysisContext } from '../context.js';
import { isObject } from '../../record.js';

/** Columns with those that say whether a cell there holds a value (`AbsenceDecl`): nothing is computed from a cell that they do not vouch for. */
export function withStates(read: readonly string[], absence: AbsenceDecl | readonly AbsenceDecl[] | undefined): readonly string[] {
  return absence === undefined ? read : [...new Set([...read, ...silenceOfDecl(absence).stateColumns])];
}

/** The names of measures. None for a record read as JSON whose measures are not a list of them. */
export function measured(measures: readonly Measure[]): readonly string[] {
  const list: unknown = measures;
  return Array.isArray(list) && list.every(isObject) ? measures.map(({ as }) => as) : [];
}

/**
 * A record whose column would land nowhere gets the table that its act reads, where the dashboard has settled one
 * (`../context.ts` · `unnamedTable`). The table goes last, whoever wrote it.
 */
export function onItsTable<R extends { readonly table?: string }>(record: R, context: BuiltinAnalysisContext): R {
  const { table = context.table, ...said } = record;
  return record.table !== undefined || table === undefined ? record : ({ ...said, table } as R);
}
