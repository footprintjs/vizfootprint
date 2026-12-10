/**
 * THE ROWS A SAVED SELECTION HOLDS — a READ, for a pointer: which rows of the
 * dashboard's default table pass every condition of one saved picture, where
 * else a relation the session holds carries them, and how many of them each
 * view on the dashboard actually draws.
 *
 * WHY it exists: a phrase that cites a saved selection lights the marks it is
 * about while it is pointed at (`ui/src/linkedPhrases`). A hover carries row
 * ids, so the picture's LOGIC has to become rows somewhere, and only the
 * session can ask an engine. Nothing lands on the log.
 *
 * ONE READ, TWO PICTURES. The work is `readRows`: a list of conditions with the
 * words a refusal names them by. A saved selection hands its conditions
 * (`readSavedRows`); a moment hands the selections in force at its commit
 * (`./momentRows.ts`). So both answer with the same refusals, limit, per-view
 * counts, relations and `notJudged`.
 *
 * ONE READ PATH. Every question here is a window, asked through the session's
 * one window read (`viewQuery`'s path, `InteractionSessionImpl · windowOf`)
 * with the picture's conditions ANDed on — so the version read beside the rows
 * and checked after them, the ids a window names rows by and what a window
 * cannot judge (`notJudged`) are the window's, never a second door's.
 *
 * WHAT IT ANSWERS:
 *  - `rowIds`: the rows the picture HOLDS — the table as it stands
 *    (`viewId: null`, nobody's clause) under every condition ANDed, the way
 *    `applySaved` lands one clause per condition.
 *  - `related`: the same rows on another table, ONLY through a relation the
 *    session holds between the two (a declared one, or the one an aggregate
 *    MINTED back to its parent — `relationsAt`): the other table's rows whose
 *    far column holds a near value of a held row. A row id is never carried
 *    across tables bare: two tables keyed `1..N` share every id and none of
 *    the rows. A table no relation joins gets nothing; one joined by two or
 *    more gets nothing either, because choosing would be a guess.
 *  - `views`: per address that draws rows, how many of the rows on ITS table
 *    its OWN window keeps — crossfilter leaves a view's own clause off, so one
 *    global count would call rows "filtered out" that the view is drawing.
 *
 * WHAT IT REFUSES, in words, rather than answering with fewer rows:
 *  - a picture the store does not hold (`not-held`);
 *  - a condition on a view that is gone, or on a layer that reads another
 *    table than the default one, or one this build cannot read;
 *  - a WALK (`neighbourhood`): applying the picture asks the walk again over
 *    today's rows, and a pointer does not walk, so the ids it recorded would be
 *    yesterday's answer;
 *  - a column the table no longer has, an engine that cannot answer, a table
 *    refreshed while it was read (`version-moved`);
 *  - more rows than {@link SAVED_ROWS_LIMIT} on any table: a hover is a list of
 *    ids, and a list cut short would light fewer rows than the picture holds.
 */
import { clauseFromWire } from '../data/clauseFromWire.js';
import { cellOf } from '../data/rowRecord.js';
import type { MatchClause, PredicateClause, Row } from '../data/types.js';
import type { RelationEdge, SavedSelection } from '../def/types.js';
import { unjudgeableColumn } from './clausesReaching.js';
import type { NotJudged, ViewQuery, ViewQueryResult } from './types.js';

/** The most rows one saved selection may light on one table: past it the read is refused, never cut short. */
export const SAVED_ROWS_LIMIT = 10_000;

/** Why a picture's rows could not be read, whoever asked (a saved selection, a moment): a code beside the sentence. */
export type RowsRefusal = 'view' | 'other-table' | 'walk' | 'unreadable' | 'column' | 'too-many' | 'engine' | 'version-moved';

/** Why a saved selection's rows could not be read — a code beside the sentence. */
export type SavedRowsRefusal = 'not-held' | 'empty' | RowsRefusal;

/** The picture's rows on another table, carried there by the one relation that joins the two. */
export interface SavedRowsRelated {
  readonly table: string;
  /** That table's rows, ONE ENTRY PER ROW, by the ids its windows name them by. */
  readonly rowIds: readonly string[];
  /** The relation that carried them: `near` on the picture's table, `far` on this one. */
  readonly via: { readonly near: string; readonly far: string };
  /**
   * The rows here that stand for MORE source rows than the picture holds — an aggregate's group of which it holds
   * some: such a row is only partly in it, and is drawn `some`, never `all`. Absent when every row here stands only
   * for rows the picture holds.
   */
  readonly partly?: readonly string[];
}

/**
 * What one view draws of the picture.
 * - `rows`: its table holds `held` of the picture's rows (its own, or carried by a relation), and its own window keeps
 *   `drawn` — of which `partly` (present when any) are rows that stand for more source rows than the picture holds.
 * - `unrelated`: its table is not the picture's and no relation the session holds joins them — it lights nothing.
 * - `ambiguous`: two or more relations join them — it lights nothing rather than choose.
 * - `not-here`: its table is not a table at this cursor (an act's table before the act).
 */
export type SavedRowsInView =
  | { readonly viewId: string; readonly label?: string; readonly table: string; readonly reach: 'rows'; readonly held: number; readonly drawn: number; readonly partly?: number }
  | { readonly viewId: string; readonly label?: string; readonly table: string; readonly reach: 'unrelated' | 'ambiguous' | 'not-here' };

export type SavedRowsResult =
  | {
      readonly ok: true;
      readonly savedId: string;
      readonly name: string;
      /** The table the picture is read on: the dashboard's default table. */
      readonly table: string;
      /** The rows the picture holds there, ONE ENTRY PER ROW, by the id a window names each row by (`ViewQueryResult.rowIds`). */
      readonly rowIds: readonly string[];
      /** The same rows on each other table a relation the session holds carries them to. */
      readonly related: readonly SavedRowsRelated[];
      /** Per address that draws rows, in map order: what its own window draws of them. */
      readonly views: readonly SavedRowsInView[];
      /** What a window read here could not judge (behind the head over replaced data): said, never hidden. */
      readonly notJudged?: readonly NotJudged[];
    }
  | { readonly ok: false; readonly savedId: string; readonly reason: SavedRowsRefusal; readonly rejected: string };

/** An address that draws rows: its table, and the name a person knows it by. */
export interface SavedRowsPlace {
  readonly address: string;
  readonly table: string;
  readonly label?: string;
}

/** Where one table's rows are read: at this extent of it (absent: every row that has landed). */
export interface RowsStanding {
  readonly extent?: number;
}

/** What the rows read asks of the session — every answer one the session already gives its other reads. */
export interface RowsReads<R extends string = never> {
  /** The dashboard's default table. */
  readonly table: string;
  readonly holdsView: (viewId: string) => boolean;
  /** The table an act at this address is gated on (a view: the default; a layer: its own). */
  readonly tableFor: (viewId: string) => string;
  /** The table's columns at the cursor, or the engine's refusal. */
  readonly columns: () => Promise<readonly { readonly name: string }[] | { readonly rejected: string }>;
  /** The tables at the cursor. */
  readonly tablesHere: () => readonly string[];
  /** The relations the session holds at the cursor: declared, then minted. */
  readonly relations: () => readonly RelationEdge[];
  /** Every address that draws rows. */
  readonly places: () => readonly SavedRowsPlace[];
  /**
   * The session's one window read, with these clauses ANDed on. `stood`, for a moment's read: the rows its commit
   * stood on — a read for nobody (`viewId: null`, the rows picked) is read at that extent, and a view's own window at
   * the rows both then and now; absent, at the cursor.
   */
  readonly window: (query: ViewQuery, also: readonly PredicateClause[], stood?: RowsStanding) => Promise<ViewQueryResult>;
  /**
   * WHERE THE ROWS STOOD, for a moment: per table, the extent its commit read (`./positionRows.ts`), or why the rows
   * of that table then cannot be known now — refused, never answered with today's rows. Absent: the rows are today's
   * at the cursor, as a saved selection's are.
   */
  readonly standing?: (table: string) => RowsStanding | RowsRefused<R>;
}

/** What the saved-selection read asks of the session: the rows read's answers, and the store. */
export interface SavedRowsReads extends RowsReads {
  readonly saved: (savedId: string) => SavedSelection | undefined;
}

/** One condition of a picture: the address that made it, its kind, and the clause it reads as (`null`: this build cannot read it). */
export interface RowsCondition {
  readonly viewId: string;
  readonly kind: string;
  readonly clause: PredicateClause | null;
}

/** The words a refusal names its picture by: who holds the rows, how to see them all, and why a walk is not walked. */
export interface RowsWords {
  /** `"coastal"`, or `the selection in force at this step`. */
  readonly subject: string;
  /** What shows rows past the limit: `apply it to see them`. */
  readonly see: string;
  /** Why a walk lights nothing, after `is a walk, `. */
  readonly walk: string;
}

/** What a table holds of the picture: the clauses that pick its rows there, and how many it holds — or why it holds none. */
type Reach = { readonly clauses: readonly PredicateClause[]; readonly held: number; readonly partly: ReadonlySet<string> } | { readonly none: 'unrelated' | 'ambiguous' | 'not-here' };

/** How many rows hold each value of `column`, by the value as the rows carry it. */
function countBy(rows: readonly Row[], column: string): Map<unknown, number> {
  const out = new Map<unknown, number>();
  for (const row of rows) out.set(cellOf(row, column), (out.get(cellOf(row, column)) ?? 0) + 1);
  return out;
}

/** The rows a picture picks, as every reader of it answers them — without the picture's own name, which its reader adds. */
export type RowsPicked = Omit<Extract<SavedRowsResult, { ok: true }>, 'ok' | 'savedId' | 'name'>;
/** A rows read refused: its code and its sentence. */
export interface RowsRefused<R extends string = never> {
  readonly refused: RowsRefusal | R;
  readonly rejected: string;
}
type Window = Extract<ViewQueryResult, { ok: true }>;

export async function readSavedRows(savedId: string, reads: SavedRowsReads): Promise<SavedRowsResult> {
  const saved = reads.saved(savedId);
  if (saved === undefined) return { ok: false, savedId, reason: 'not-held', rejected: `no saved selection "${savedId}" is held` };
  if (saved.conditions.length === 0) return { ok: false, savedId, reason: 'empty', rejected: `"${saved.name}" names no condition` };
  const conditions = saved.conditions.map((c) => ({ viewId: c.viewId, kind: c.kind, clause: clauseFromWire(c.kind, c.field, c.value, c.fields) }));
  const words = { subject: `"${saved.name}"`, see: 'apply it to see them', walk: 'asked again only when the selection is applied' };
  const read = await readRows(conditions, words, reads);
  return 'refused' in read ? { ok: false, savedId, reason: read.refused, rejected: read.rejected } : { ok: true, savedId, name: saved.name, ...read };
}

/**
 * THE ONE ROWS READ: the rows a list of conditions picks, ANDed over the
 * default table, where a relation carries them, and what each view draws of
 * them — or the refusal that says why not. A saved selection
 * (`readSavedRows`) and the selection in force at a moment (`./momentRows.ts`)
 * are both asked through it, so they share every refusal, the limit, the
 * per-view counts, the relations and `notJudged`.
 */
export async function readRows<R extends string = never>(conditions: readonly RowsCondition[], words: RowsWords, reads: RowsReads<R>): Promise<RowsPicked | RowsRefused<R>> {
  const refuse = (refused: RowsRefusal, rejected: string): RowsRefused<R> => ({ refused, rejected });
  const { table } = reads;
  const clauses: PredicateClause[] = [];
  for (const c of conditions) {
    if (!reads.holdsView(c.viewId)) return refuse('view', `its condition on "${c.viewId}" names a view no longer on the dashboard`);
    if (reads.tableFor(c.viewId) !== table) return refuse('other-table', `its condition on "${c.viewId}" reads table "${reads.tableFor(c.viewId)}", not "${table}"`);
    if (c.kind === 'neighbourhood') return refuse('walk', `its condition on "${c.viewId}" is a walk, ${words.walk}`);
    if (c.clause === null) return refuse('unreadable', `its condition on "${c.viewId}" cannot be read by this build`);
    clauses.push(c.clause);
  }
  const columns = await reads.columns();
  if ('rejected' in columns) return refuse('engine', columns.rejected);
  const has = new Set(columns.map((c) => c.name));
  for (const clause of clauses) {
    const missing = unjudgeableColumn(clause, has);
    if (missing !== undefined) return refuse('column', `table "${table}" no longer has the column "${missing}"`);
  }
  const unjudged = new Map<string, NotJudged>();
  /** One window over `on`, where its rows stood, its refusal in the read's words, and what it could not judge kept. */
  const read = async (query: ViewQuery, also: readonly PredicateClause[], on: string): Promise<Window | RowsRefused<R>> => {
    const stood = reads.standing?.(on);
    if (stood !== undefined && 'refused' in stood) return stood;
    const w = await reads.window(query, also, stood);
    if (!w.ok) return refuse(w.reason === 'version-moved' ? 'version-moved' : 'engine', w.rejected);
    for (const n of w.notJudged ?? []) unjudged.set(`${n.table}\u001f${n.reason}`, n);
    return w;
  };
  const tooMany = (count: number, on: string): RowsRefused<R> =>
    refuse('too-many', `${words.subject} holds ${String(count)} rows${on === table ? '' : ` on table "${on}"`}, more than the ${String(SAVED_ROWS_LIMIT)} a pointer lights — ${words.see}`);

  const relations = reads.relations();
  const joining = (other: string): readonly RelationEdge[] => relations.filter((r) => (r.from.table === table && r.to.table === other) || (r.to.table === table && r.from.table === other));
  // the held rows carry the near column of every relation they may travel, read in the same window
  const near = [...new Set(relations.flatMap((r) => (r.from.table === table ? [r.from.column] : r.to.table === table ? [r.to.column] : [])))];
  const held = await read({ table, viewId: null, columns: near, limit: SAVED_ROWS_LIMIT }, clauses, table);
  if ('refused' in held) return held;
  if (held.count > SAVED_ROWS_LIMIT) return tooMany(held.count, table);

  const related: SavedRowsRelated[] = [];
  const here = new Set(reads.tablesHere());
  const reachOf = async (other: string): Promise<Reach | RowsRefused<R>> => {
    if (other === table) return { clauses, held: held.rowIds.length, partly: new Set() };
    if (!here.has(other)) return { none: 'not-here' };
    const joins = joining(other);
    if (joins.length === 0) return { none: 'unrelated' };
    if (joins.length > 1) return { none: 'ambiguous' };
    const r = joins[0]!;
    const via = r.from.table === table ? { near: r.from.column, far: r.to.column } : { near: r.to.column, far: r.from.column };
    const values = [...new Set(held.rows.map((row) => cellOf(row, via.near)))];
    const match: MatchClause = { kind: 'match', field: via.far, values };
    const carried = await read({ table: other, viewId: null, columns: [via.far], limit: SAVED_ROWS_LIMIT }, [match], other);
    if ('refused' in carried) return carried;
    if (carried.count > SAVED_ROWS_LIMIT) return tooMany(carried.count, other);
    // COVERAGE: a row here stands for every source row sharing its value. It is wholly in the picture only when the
    // picture holds every one of them — an aggregate's group of which it holds some is only partly in it.
    const sharing = await read({ table, viewId: null, columns: [via.near], limit: SAVED_ROWS_LIMIT }, [{ kind: 'match', field: via.near, values }], table);
    if ('refused' in sharing) return sharing;
    if (sharing.count > SAVED_ROWS_LIMIT) {
      return refuse('too-many', `${words.subject} shares its "${via.near}" values with ${String(sharing.count)} rows of "${table}", more than the ${String(SAVED_ROWS_LIMIT)} read to tell which rows of "${other}" it fills — ${words.see}`);
    }
    const heldBy = countBy(held.rows, via.near);
    const standsFor = countBy(sharing.rows, via.near);
    // a value whose counts cannot be matched up is never claimed whole
    const whole = (v: unknown): boolean => heldBy.get(v) !== undefined && heldBy.get(v) === standsFor.get(v);
    const partly = carried.rowIds.filter((_, i) => !whole(cellOf(carried.rows[i]!, via.far)));
    related.push({ table: other, rowIds: carried.rowIds, via, ...(partly.length > 0 ? { partly } : {}) });
    return { clauses: [match], held: carried.rowIds.length, partly: new Set(partly) };
  };

  const reaches = new Map<string, Reach>();
  const views: SavedRowsInView[] = [];
  for (const place of reads.places()) {
    let reach = reaches.get(place.table);
    if (reach === undefined) {
      const found = await reachOf(place.table);
      if ('refused' in found) return found;
      reaches.set(place.table, (reach = found));
    }
    const named = { viewId: place.address, ...(place.label !== undefined ? { label: place.label } : {}), table: place.table };
    if ('none' in reach) {
      views.push({ ...named, reach: reach.none });
      continue;
    }
    // what THIS view draws: its own window — the clauses that reach it, its own left off — with the picture's ANDed on;
    // its rows are listed only when some rows of its table are partly in it, to count those it draws
    const drawn = await read({ viewId: place.address, columns: [], limit: reach.partly.size > 0 ? SAVED_ROWS_LIMIT : 0 }, reach.clauses, place.table);
    if ('refused' in drawn) return drawn;
    const partly = drawn.rowIds.filter((id) => reach.partly.has(id)).length;
    views.push({ ...named, reach: 'rows', held: reach.held, drawn: drawn.count, ...(partly > 0 ? { partly } : {}) });
  }
  return {
    table,
    rowIds: held.rowIds,
    related,
    views,
    ...(unjudged.size > 0 ? { notJudged: [...unjudged.values()] } : {}),
  };
}
