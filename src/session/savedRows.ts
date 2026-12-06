/**
 * THE ROWS A SAVED SELECTION HOLDS — a READ, for a pointer: which rows of the
 * dashboard's default table pass every condition of one saved picture, by the
 * row ids a window names them by, and how many of those the live selections
 * keep here.
 *
 * WHY it exists: a phrase that cites a saved selection lights the marks it is
 * about while it is pointed at (`ui/src/linking`). A hover carries row ids
 * (`RenderState.hover`), so the picture's LOGIC has to become rows somewhere,
 * and only the session can ask an engine. Nothing lands on the log.
 *
 * WHAT "holds" means: the rows applying the picture would leave in the
 * whole-dashboard truth — every condition ANDed, the way `applySaved` lands one
 * clause per condition and the overview counts every live clause. It is asked
 * over today's rows at the cursor, through the same door every window reads
 * through (the logical/physical translation, the extent of a growing source).
 *
 * WHAT IT REFUSES, in words, rather than answering with fewer rows:
 *  - a picture the store does not hold (`not-held`);
 *  - a condition on a view that is gone, or on a layer that reads another
 *    table than the default one, or one this build cannot read;
 *  - a WALK (`neighbourhood`): applying the picture asks the walk again over
 *    today's rows, and a pointer does not walk, so the ids it recorded would be
 *    yesterday's answer;
 *  - a column the table no longer has, or an engine that cannot answer;
 *  - more rows than {@link SAVED_ROWS_LIMIT}: a hover is a list of ids, and a
 *    list cut short would light fewer rows than the picture holds.
 */
import { clauseFromWire } from '../data/clauseFromWire.js';
import type { DataProviderRejection, EvaluateOptions, EvaluateResult, PredicateClause, Row } from '../data/types.js';
import { isRejection } from '../data/types.js';
import type { SavedSelection } from '../def/types.js';
import { unjudgeableColumn } from './clausesReaching.js';

/** The most rows one saved selection may light: past it the read is refused, never cut short. */
export const SAVED_ROWS_LIMIT = 10_000;

/** Why a saved selection's rows could not be read — a code beside the sentence. */
export type SavedRowsRefusal = 'not-held' | 'empty' | 'view' | 'other-table' | 'walk' | 'unreadable' | 'column' | 'too-many' | 'engine';

export type SavedRowsResult =
  | {
      readonly ok: true;
      readonly savedId: string;
      readonly name: string;
      /** The table the rows are read from: the dashboard's default table. */
      readonly table: string;
      /** The rows the picture holds, ONE ENTRY PER ROW, by the id a window names each row by (`ViewQueryResult.rowIds`). */
      readonly rowIds: readonly string[];
      /** How many of those rows the live selections keep here; `rowIds.length - shown` are filtered out. */
      readonly shown: number;
    }
  | { readonly ok: false; readonly savedId: string; readonly reason: SavedRowsRefusal; readonly rejected: string };

/** What the read asks of the session — every answer one the session already gives its other reads. */
export interface SavedRowsReads {
  /** The dashboard's default table. */
  readonly table: string;
  readonly saved: (savedId: string) => SavedSelection | undefined;
  readonly holdsView: (viewId: string) => boolean;
  /** The table an act at this address is gated on (a view: the default; a layer: its own). */
  readonly tableFor: (viewId: string) => string;
  /** The table's columns at the cursor, or the engine's refusal. */
  readonly columns: () => Promise<readonly { readonly name: string }[] | { readonly rejected: string }>;
  /** The live clauses a count over the table applies (the whole-dashboard truth). */
  readonly live: () => Promise<readonly PredicateClause[]>;
  /** One read over the table, through the session's own door. */
  readonly evaluate: (clauses: readonly PredicateClause[], options: EvaluateOptions) => Promise<EvaluateResult | DataProviderRejection>;
  /** The id a window names a row by. */
  readonly rowId: (row: Row, index: number | undefined) => string;
}

/** The engine's refusal, narrowed to its own shape (`isRejection` answers only whether it is one). */
const refused = (r: EvaluateResult | DataProviderRejection): r is DataProviderRejection => isRejection(r);

export async function readSavedRows(savedId: string, reads: SavedRowsReads): Promise<SavedRowsResult> {
  const refuse = (reason: SavedRowsRefusal, rejected: string): SavedRowsResult => ({ ok: false, savedId, reason, rejected });
  const saved = reads.saved(savedId);
  if (saved === undefined) return refuse('not-held', `no saved selection "${savedId}" is held`);
  if (saved.conditions.length === 0) return refuse('empty', `"${saved.name}" names no condition`);
  const { table } = reads;
  const clauses: PredicateClause[] = [];
  for (const c of saved.conditions) {
    if (!reads.holdsView(c.viewId)) return refuse('view', `its condition on "${c.viewId}" names a view no longer on the dashboard`);
    if (reads.tableFor(c.viewId) !== table) return refuse('other-table', `its condition on "${c.viewId}" reads table "${reads.tableFor(c.viewId)}", not "${table}"`);
    if (c.kind === 'neighbourhood') return refuse('walk', `its condition on "${c.viewId}" is a walk, asked again only when the selection is applied`);
    const clause = clauseFromWire(c.kind, c.field, c.value, c.fields);
    if (clause === null) return refuse('unreadable', `its condition on "${c.viewId}" cannot be read by this build`);
    clauses.push(clause);
  }
  const columns = await reads.columns();
  if ('rejected' in columns) return refuse('engine', columns.rejected);
  const has = new Set(columns.map((c) => c.name));
  for (const clause of clauses) {
    const missing = unjudgeableColumn(clause, has);
    if (missing !== undefined) return refuse('column', `table "${table}" no longer has the column "${missing}"`);
  }
  const held = await reads.evaluate(clauses, { mode: 'rows', indices: true, limit: SAVED_ROWS_LIMIT });
  if (refused(held)) return refuse('engine', held.detail ?? held.reason);
  if (held.count > SAVED_ROWS_LIMIT) return refuse('too-many', `"${saved.name}" holds ${String(held.count)} rows, more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — apply it to see them`);
  const rows = held.rows ?? [];
  const indices = held.indices ?? [];
  const rowIds = rows.map((row, i) => reads.rowId(row, indices[i]));
  const kept = await reads.evaluate([...clauses, ...(await reads.live())], { mode: 'count' });
  if (refused(kept)) return refuse('engine', kept.detail ?? kept.reason);
  return { ok: true, savedId, name: saved.name, table, rowIds, shown: kept.count };
}
