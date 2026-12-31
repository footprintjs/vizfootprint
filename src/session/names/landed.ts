import { columnsLandedBy } from '../../def/builtin/columns.js';
import { kindOf } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtin/names.js';
import { tableFilledBy } from '../../def/filledBy.js';
import type { DashboardRuntime } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { ownTableOf, type LandedName } from './rule.js';

/** The columns of an act of code, as its commit says them: none where it computed no column of its table, `undefined` where a version before 11.8.0 wrote it. */
export function columnsOfCode(act: AnalysisAct | undefined): readonly LandedName[] | undefined {
  return act?.lands === undefined ? undefined : columnsOn(act.lands, act.landsOn ?? act.table);
}

const columnsOn = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));

/**
 * WHAT AN ACT LANDED WHERE IT WAS MADE: the columns of its code, as its commit says them (`AnalysisAct.lands`), or the
 * names its record gives, or the table that the definition says it fills. An older commit of code does not name its
 * columns, and then nobody can tell. Empty for an act that is wholly in its own answer.
 *
 * `record`: the one it ran. For code that is the record, if any, that this session has under its id by now. It is not what
 * ran there, so it is asked only where the commit does not say what landed.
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
  const byCode = columnsOfCode(act);
  if (byCode !== undefined && byCode.length > 0) return byCode;
  const asked = byCode === undefined ? record : undefined;
  if (asked !== undefined && kindOf(asked).lands === 'columns') return columnsOn(columnsLandedBy(asked, relations), ownTableOf(asked));
  const cut = asked === undefined ? undefined : kindOf(asked).cuts?.(asked);
  const table = cut?.name ?? tableFilledBy(def, analysisId);
  // where the dashboard has come to declare a table that this act cut, the declared one is read
  return table === undefined || (cut !== undefined && tables.includes(table)) ? [] : [{ kind: 'table', name: table, table }];
}
