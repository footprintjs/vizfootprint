import { ANALYSIS_VIEW_PREFIX } from '../branches/fold.js';
import { builtinChannel } from '../def/builtin/channels.js';
import { columnsLandedBy } from '../def/builtin/columns.js';
import type { BuiltinAnalysisDecl } from '../def/builtin/names.js';
import { isBuiltinRecord, validateBuiltinAnalysis } from '../def/builtin/validate.js';
import type { CommitRecord } from '../log/index.js';
import { analysisActOf, type AnalysisAct } from '../session/namespaces.js';
import type { Dashboard } from './dashboard.js';

/** What the commit of a calculation says of it. */
export interface Calculation {
  readonly id: string;
  /** The act: which table it read, what it was handed, what it made. Absent where the commit does not name the table. */
  readonly act?: AnalysisAct;
  /** One of the library's own calculations, as data. Absent for the page's own code. */
  readonly record?: BuiltinAnalysisDecl;
  /**
   * Why nobody can say from here which columns it read or made, where that is so:
   * - `no table`: the commit does not name the table;
   * - `unreadable`: its record is not one that this version, with this definition, can read;
   * - `older code`: it was code, recorded by a version whose commits do not name the columns it made.
   */
  readonly open?: 'no table' | 'unreadable' | 'older code';
}

/** The calculation of a commit, or nothing for any other commit. */
export function calculationOf({ viewId, value }: CommitRecord, dashboard: Dashboard): Calculation | undefined {
  if (!viewId.startsWith(ANALYSIS_VIEW_PREFIX)) return undefined;
  const id = viewId.slice(ANALYSIS_VIEW_PREFIX.length);
  const act = analysisActOf(value);
  if (act === undefined) return { id, open: 'no table' };
  const record = act.def ?? (act.lands === undefined ? declaredRecord(id, dashboard) : undefined);
  if (record === undefined) return { id, act, ...(act.lands === undefined ? { open: 'older code' } : {}) };
  return readable(record, dashboard) ? { id, act, record } : { id, act, open: 'unreadable' };
}

/** An act without a record of its own ran what is declared under its id. */
function declaredRecord(id: string, { def }: Dashboard): BuiltinAnalysisDecl | undefined {
  const declared = Object.entries(def.analyses ?? {}).find(([name]) => name === id)?.[1];
  return isBuiltinRecord(declared) ? declared : undefined;
}

/** It is a kind that this version knows, with options that this version takes, and what makes columns can name them here: one that brings columns over follows a relation. */
function readable(record: BuiltinAnalysisDecl, { relations }: Dashboard): boolean {
  const problems: string[] = [];
  validateBuiltinAnalysis(record, 'record', problems);
  return problems.length === 0 && (builtinChannel(record.builtin) !== 'columns' || columnsLandedBy(record, relations).length > 0);
}
