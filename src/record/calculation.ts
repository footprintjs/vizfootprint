import { ANALYSIS_VIEW_PREFIX } from '../branches/fold.js';
import { builtinChannel } from '../def/builtin/channels.js';
import { columnsLandedBy } from '../def/builtin/columns.js';
import type { BuiltinAnalysisDecl } from '../def/builtin/names.js';
import { isBuiltinRecord, validateBuiltinAnalysis } from '../def/builtin/validate.js';
import { TEST_ANALOG_FIELD } from '../fdr/fromLog.js';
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
   * Which rows of its table it was handed, where the page handed in none: `all` of them where it makes columns, because each value
   * goes beside its own row, and else those that the picks left (`picked`). `untold` where its commit does not say which of the two.
   */
  readonly rowsRead: 'all' | 'picked' | 'untold';
  /**
   * Why nobody can say from here which columns it read or made, where that is so:
   * - `no table`: the commit does not name the table;
   * - `unreadable`: its record is not one that this version, with this definition, can read;
   * - `older code`: it was code, recorded by a version whose commits do not name the columns it made.
   */
  readonly open?: 'no table' | 'unreadable' | 'older code';
}

/** The calculation of a commit, or nothing for any other commit. */
export function calculationOf({ viewId, field, value }: CommitRecord, dashboard: Dashboard): Calculation | undefined {
  if (!viewId.startsWith(ANALYSIS_VIEW_PREFIX)) return undefined;
  const id = viewId.slice(ANALYSIS_VIEW_PREFIX.length);
  const act = analysisActOf(value);
  if (act === undefined) return { id, open: 'no table', rowsRead: 'untold' };
  const record = act.def ?? (act.lands === undefined ? declaredRecord(id, dashboard) : undefined);
  if (record !== undefined) {
    if (!readable(record, dashboard)) return { id, act, open: 'unreadable', rowsRead: 'untold' };
    return { id, act, record, rowsRead: builtinChannel(record.builtin) === 'columns' ? 'all' : 'picked' };
  }
  if (act.lands === undefined) return { id, act, open: 'older code', rowsRead: 'untold' };
  // only columns go to another table. Code of which no column can land is no step, but for a test, which leaves its p-value
  if (act.lands.length > 0 || act.landsOn !== undefined) return { id, act, rowsRead: 'all' };
  return { id, act, rowsRead: field === TEST_ANALOG_FIELD ? 'untold' : 'picked' };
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
