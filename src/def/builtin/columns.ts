import { broughtColumnNames } from '../../analysis/bringOver/columns.js';
import { parseFormula } from '../../analysis/formula/parser.js';
import { CLUSTER_COLUMN } from '../../analysis/landedNames.js';
import { DEFAULT_GRAPH_COLUMNS, PLACE_COLUMNS } from '../../analysis/layout/contract.js';
import { silenceOfDecl } from '../../data/silence.js';
import { readsOf, readsOfAggregate, readsOfColumn } from '../../derive/reads.js';
import { relationFollowed } from '../../derive/rollup/relation.js';
import type { AbsenceDecl, RelationEdge } from '../types.js';
import { absenceOf, absenceRead, keyOf, type BuiltinAnalysisContext } from './context.js';
import type { BuiltinAnalysisDecl } from './names.js';
import { endsFor, joinsFor, tiesFor } from './ties.js';

/**
 * THE COLUMNS OF A RECORD, WITHOUT A RUN. A replay that cannot make an act again asks which names are missing then, and
 * whether a later act reads one of them (`../../session/runtime/replay/notMade.ts`). A saved session that is read without
 * a dashboard has nobody else to ask (`../../record/`).
 *
 * No kind is answered by `default`: a new one does not compile until it has a case in each.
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

/** The columns that this record reads on its own table: what its analysis declares (`AnalysisDef.inputs`), in that order. */
export function columnsRead(record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): readonly string[] {
  const { relations = [] } = context;
  switch (record.builtin) {
    case 'formula': {
      const parsed = parseFormula(record.expression);
      return parsed.ok ? parsed.columns : [];
    }
    case 'derive':
      return withStates(readsOfColumn(record.column).reads, absenceRead(record, context));
    case 'aggregate':
      return withStates(readsOfAggregate(record).reads, absenceRead(record, context));
    case 'keyedColumn': {
      const key = keyOf(context, record.table);
      return key === undefined ? [] : [key];
    }
    case 'clustering':
      return [record.column];
    case 'groupBy':
      return [record.by, record.measure];
    case 'correlation':
    case 'regression':
      return [record.x, record.y];
    case 'rank':
      return record.schema.columns.map(({ name }) => name);
    case 'layout': {
      // `stress` starts from the places that an earlier act left
      const places = record.algo === 'stress' ? columnsLandedBy(record, relations) : [];
      const cells = record.row === undefined || record.column === undefined ? [] : [record.row, record.column];
      return [record.key ?? DEFAULT_GRAPH_COLUMNS.key, ...places, ...cells];
    }
    case 'bringOver':
      return joinsFor(record, relations).map(({ column }) => column);
    case 'rollup': {
      const tie = relationFollowed(record.by, tiesFor(record, relations));
      return tie === undefined ? [] : [tie.key];
    }
  }
}

/** …with the columns that say whether a cell there holds a value (`AbsenceDecl`): nothing is computed from a cell that they do not vouch for. */
function withStates(read: readonly string[], absence: AbsenceDecl | readonly AbsenceDecl[] | undefined): readonly string[] {
  return absence === undefined ? read : [...new Set([...read, ...silenceOfDecl(absence).stateColumns])];
}

/** The tables that this record reads beside its own (`AnalysisDef.reads`). */
export function tablesReadBeside(record: BuiltinAnalysisDecl): readonly string[] {
  switch (record.builtin) {
    case 'bringOver':
    case 'rollup':
      return [record.from];
    case 'layout':
      return [record.edges ?? 'edges'];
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

/** The columns that this record reads on such a table: an analysis declares only the name of the table. */
export function columnsReadBeside(record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): readonly string[] {
  const { relations = [] } = context;
  switch (record.builtin) {
    case 'bringOver':
      return [...new Set([...joinsFor(record, relations).map(({ key }) => key), ...record.columns])];
    case 'rollup': {
      const tie = relationFollowed(record.by, tiesFor(record, relations));
      const read = readsOf(record.where, record.measures.reduce<string[]>((into, measure) => readsOf(measure.expr, into), tie === undefined ? [] : [tie.column]));
      return withStates(read, absenceOf(context, record.from));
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
