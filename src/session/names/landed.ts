import { columnsLandedBy } from '../../def/builtin/columns.js';
import { kindOf } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtin/names.js';
import { tableFilledBy } from '../../def/filledBy.js';
import type { DashboardRuntime } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { ownTableOf, type LandedName } from './rule.js';

/**
 * The columns that an act of code landed, as its commit says them. `undefined` where it names none: it computed no column
 * of its table, or a version before 11.8.0 wrote it.
 */
export function landedByCode(act: AnalysisAct | undefined): readonly LandedName[] | undefined {
  return act?.lands === undefined || act.lands.length === 0 ? undefined : columnsOn(act.lands, act.landsOn ?? act.table);
}

const columnsOn = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));

/**
 * WHAT AN ACT LANDED WHERE IT WAS MADE: the columns of its code, as its commit says them (`AnalysisAct.lands`), or the
 * names its record gives, or the table that the definition says it fills. An older commit of code does not name its
 * columns, and then nobody can tell. Empty for an act that is wholly in its own answer.
 *
 * A replay asks this of an act that it cannot make again (`../runtime/replay/notMade.ts`), and so does whoever reads a
 * saved session without opening it (`../../record/`): it needs the definition and the commit, and no session.
 */
export function landedWhereMade(
  { def, tables, relations }: Pick<DashboardRuntime, 'def' | 'tables' | 'relations'>,
  analysisId: string,
  record: BuiltinAnalysisDecl | undefined,
  act: AnalysisAct | undefined,
): readonly LandedName[] {
  const byCode = landedByCode(act);
  if (byCode !== undefined) return byCode;
  if (record !== undefined && kindOf(record).lands === 'columns') return columnsOn(columnsLandedBy(record, relations), ownTableOf(record));
  const cut = record === undefined ? undefined : kindOf(record).cuts?.(record);
  const table = cut?.name ?? tableFilledBy(def, analysisId);
  // where the dashboard has come to declare a table that this act cut, the declared one is read
  return table === undefined || (cut !== undefined && tables.includes(table)) ? [] : [{ kind: 'table', name: table, table }];
}
