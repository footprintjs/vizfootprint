import { columnsLandedBy } from '../../def/builtin/columns.js';
import { kindOf } from '../../def/builtin/kinds/index.js';
import type { BuiltinAnalysisDecl } from '../../def/builtin/names.js';
import { tableFilledBy } from '../../def/filledBy.js';
import type { DashboardRuntime } from '../../def/types.js';
import type { AnalysisAct } from '../namespaces.js';
import { columnsOfCut, ownTableOf, type LandedName } from './rule.js';

/**
 * What the commit of an act says of its columns. It names them where nobody could tell from its record alone: for code, for
 * a record that names them after the relations of the dashboard, and where the table holds one of them itself. A commit of a
 * record that says them all by itself does not repeat them.
 */
export function columnsToName(record: BuiltinAnalysisDecl | undefined, landing: readonly string[]): Pick<AnalysisAct, 'lands'> {
  const said = record === undefined ? undefined : columnsLandedBy(record, []);
  return said?.length === landing.length && said.every((name) => landing.includes(name)) ? {} : { lands: landing };
}

/** …and read back: none where it computed no column of its table, `undefined` where it does not name them. A version before 11.8.0 never did, and one up to 14.0.0 did for code only. */
export function columnsNamed(act: AnalysisAct | undefined): readonly LandedName[] | undefined {
  return act?.lands === undefined ? undefined : columnsOn(act.lands, act.landsOn ?? act.table);
}

const columnsOn = (names: readonly string[], table: string): LandedName[] => names.map((name) => ({ kind: 'column', name, table }));

/**
 * WHAT AN ACT LANDED WHERE IT WAS MADE: the columns that its commit names (`AnalysisAct.lands`), or the names its record
 * gives, or the table that the definition says it fills. An older commit of code does not name its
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
  const named = columnsNamed(act);
  if (named !== undefined && named.length > 0) return named;
  const asked = named === undefined ? record : undefined;
  if (asked !== undefined && kindOf(asked).lands === 'columns') return columnsOn(columnsLandedBy(asked, relations), ownTableOf(asked));
  const cut = asked === undefined ? undefined : kindOf(asked).cuts?.(asked);
  const table = cut?.name ?? tableFilledBy(def, analysisId);
  // where the dashboard has come to declare a table that this act cut, the declared one is read
  return table === undefined || (cut !== undefined && tables.includes(table)) ? [] : [{ kind: 'table', name: table, table }];
}

/** …and all the names that it holds from its commit on: `landed`, and the columns of a table that its record cut, also where the dashboard has come to declare a table of that name. */
export function heldWhereMade(landed: readonly LandedName[], record: BuiltinAnalysisDecl | undefined, act: AnalysisAct | undefined): readonly LandedName[] {
  return record === undefined || act?.lands !== undefined ? landed : [...landed, ...columnsOfCut(record)];
}
