import { columnsLandedBy } from '../../def/builtin/columns.js';
import { kindsIn } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtin/names.js';
import { tableFilledBy } from '../../def/filledBy.js';
import type { DashboardRuntime } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { ownTableOf, type LandedName } from './rule.js';

/**
 * WHAT AN ACT LANDED WHERE IT WAS MADE: the columns of its code, as its commit says them (`AnalysisAct.lands`), or the
 * names its record gives, or the table that the definition says it fills. An older commit of code does not name its
 * columns, and then nobody can tell. Empty for an act that is wholly in its own answer.
 *
 * A replay asks this of an act that it cannot make again (`../runtime/replay/notMade.ts`), and so does whoever reads a
 * saved session without opening it (`../../record/`): it needs the definition and the commit, and no session.
 */
export function landedWhereMade(
  dashboard: Pick<DashboardRuntime, 'def' | 'tables' | 'relations' | 'kinds'>,
  analysisId: string,
  record: BuiltinAnalysisDecl | undefined,
  act: AnalysisAct | undefined,
): readonly LandedName[] {
  const kinds = kindsIn(dashboard);
  const columns = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));
  if (act?.lands !== undefined && act.lands.length > 0) return columns(act.lands, act.landsOn ?? act.table);
  if (record !== undefined && kinds.of(record).lands === 'columns') return columns(columnsLandedBy(record, dashboard.relations, kinds), ownTableOf(record, kinds));
  const cut = record === undefined ? undefined : kinds.of(record).cuts?.(record);
  const table = cut?.name ?? tableFilledBy(dashboard.def, analysisId);
  // where the dashboard has come to declare a table that this act cut, the declared one is read
  return table === undefined || (cut !== undefined && dashboard.tables.includes(table)) ? [] : [{ kind: 'table', name: table, table }];
}
