import type { RelationEdge } from '../types.js';
import { kindOf } from './kinds/index.js';
import type { BuiltinAnalysisDecl } from './names.js';

/**
 * THE COLUMNS OF A RECORD, WITHOUT A RUN. A replay that cannot make an act again asks which names are missing then, and
 * whether a later act reads one of them (`../../session/runtime/replay/notMade.ts`). A saved session that is read without
 * a dashboard has nobody else to ask (`../../record/`).
 */

/** The columns that an act of this record lands, a kind's default names among them. None for a kind that lands no column. */
export function columnsLandedBy(record: BuiltinAnalysisDecl, relations: readonly RelationEdge[]): readonly string[] {
  const kind = kindOf(record);
  return kind.columns?.(record, relations) ?? kind.names?.(record).columns ?? [];
}

/** The columns of the table that an act of this record cuts, in the order they land. None for a kind that cuts none, and none for code. */
export function columnsCutBy(record: BuiltinAnalysisDecl | undefined): readonly string[] {
  const cut = record === undefined ? undefined : kindOf(record).cuts?.(record);
  return cut === undefined ? [] : [...cut.groupBy, ...cut.measures.map(({ as }) => as)];
}
