import type { RelationEdge } from '../types.js';
import type { KindFacts, TableCut } from './kind.js';
import type { Kinds } from './kinds/index.js';
import type { BuiltinAnalysisDecl } from './names.js';

/**
 * THE COLUMNS OF A RECORD, WITHOUT A RUN. A replay that cannot make an act again asks which names are missing then, and
 * whether a later act reads one of them (`../../session/runtime/replay/notMade.ts`). A saved session that is read without
 * a dashboard has nobody else to ask (`../../record/`).
 */

/** The table that a record fixes for its columns: the one it names, else the one that its kind has of its own. Fixed by neither, it is `data`. */
export function tableFixedBy(record: object, { ownTable }: Pick<KindFacts, 'ownTable'>): string | undefined {
  const { table } = record as { readonly table?: unknown };
  return typeof table === 'string' ? table : ownTable;
}

/** The columns that an act of this record lands, a kind's default names among them. None for a kind that lands no column. */
export function columnsLandedBy(record: BuiltinAnalysisDecl, relations: readonly RelationEdge[], kinds: Kinds): readonly string[] {
  return columnsLandedAs(kinds.of(record), record, relations);
}

/** …as its kind says it. */
export function columnsLandedAs<R extends { readonly builtin: string }>(kind: KindFacts<R>, record: R, relations: readonly RelationEdge[]): readonly string[] {
  return kind.columns?.(record, relations) ?? kind.names?.(record).columns ?? [];
}

/** The columns of the table that an act of this record cuts, in the order they land. None for a kind that cuts none, and none for code. */
export function columnsCutBy(record: BuiltinAnalysisDecl | undefined, kinds: Kinds): readonly string[] {
  const cut = record === undefined ? undefined : kinds.of(record).cuts?.(record);
  return cut === undefined ? [] : columnsOfCut(cut);
}

/** The columns of a cut table: what it is grouped by, and then its measures. */
export function columnsOfCut({ groupBy, measures }: TableCut): readonly string[] {
  return [...groupBy, ...measures.map(({ as }) => as)];
}
