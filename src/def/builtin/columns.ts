import { broughtColumnNames } from '../../analysis/bringOver/columns.js';
import { CLUSTER_COLUMN } from '../../analysis/builtins.js';
import { DEFAULT_GRAPH_COLUMNS, PLACE_COLUMNS } from '../../analysis/layout/contract.js';
import { silenceOfDecl } from '../../data/silence.js';
import { readsOf } from '../../derive/analysis.js';
import { relationFollowed } from '../../derive/rollup/relation.js';
import type { RelationEdge } from '../types.js';
import { absenceOf, type BuiltinAnalysisContext } from './context.js';
import { endsFor, joinsFor, tiesFor } from './factory.js';
import type { BuiltinAnalysisDecl } from './names.js';

/**
 * THE COLUMNS OF A RECORD, WITHOUT A RUN. A replay that cannot make an act again asks which names are missing then, and
 * whether a later act reads one of them (`../../session/runtime/replay/notMade.ts`).
 *
 * No kind is answered by `default`: a new one does not compile until it has a case in both.
 */

/** The columns that an act of this record lands, a kind's default names among them. None for a kind that lands no column. */
export function columnsLandedBy(record: BuiltinAnalysisDecl, relations: readonly RelationEdge[]): readonly string[] {
  switch (record.builtin) {
    case 'formula':
    case 'derive':
    case 'keyedColumn':
      return [record.name];
    case 'clustering':
      return [record.outColumn ?? CLUSTER_COLUMN];
    case 'layout':
      return [record.xColumn ?? PLACE_COLUMNS.x, record.yColumn ?? PLACE_COLUMNS.y];
    case 'bringOver':
      return broughtColumnNames(joinsFor(record, relations), record.columns);
    case 'rollup':
      return record.measures.map((measure) => measure.as);
    case 'aggregate':
    case 'groupBy':
    case 'correlation':
    case 'regression':
    case 'rank':
      return [];
  }
}

/**
 * The columns that this record reads on the table BESIDE its own. An analysis declares what it reads on its own table
 * (`AnalysisDef.inputs`), and of the others only their names (`AnalysisDef.reads`).
 */
export function columnsReadBeside(record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): readonly string[] {
  const { relations = [] } = context;
  switch (record.builtin) {
    case 'bringOver':
      return [...new Set([...joinsFor(record, relations).map(({ key }) => key), ...record.columns])];
    case 'rollup': {
      const tie = relationFollowed(record.by, tiesFor(record, relations));
      const read = readsOf(record.where, record.measures.reduce<string[]>((into, measure) => readsOf(measure.expr, into), tie === undefined ? [] : [tie.column]));
      // …and the ones that say whether a cell there holds a value (`AbsenceDecl`): it sums none that they do not vouch for
      return [...new Set([...read, ...silenceOfDecl(absenceOf(context, record.from) ?? []).stateColumns])];
    }
    case 'layout': {
      const { ends } = endsFor(record, relations);
      return [record.from ?? ends?.source ?? DEFAULT_GRAPH_COLUMNS.from, record.to ?? ends?.target ?? DEFAULT_GRAPH_COLUMNS.to];
    }
    case 'formula':
    case 'derive':
    case 'keyedColumn':
    case 'clustering':
    case 'aggregate':
    case 'groupBy':
    case 'correlation':
    case 'regression':
    case 'rank':
      return [];
  }
}
