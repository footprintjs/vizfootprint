/**
 * THE IN-PROCESS ADAPTER — a `SheetData` over a live session's view-query
 * port. It adds nothing: the session already owns which clauses reach a view,
 * which columns the cursor sees, which column is the row key, and what a
 * window's identity is, so this is a translation and a refusal pass-through,
 * never a second opinion.
 *
 * Two things it does own. A THROW is turned into a refusal with the thrown
 * message — a grid must never freeze on a rejected promise with nothing said.
 * And an ABORTED window is dropped: the scroll has already moved on, so the
 * rows are answered with a sentence nobody will show rather than painted over
 * a newer window.
 *
 * The session is read STRUCTURALLY (the same rule `ui/src/adapter/sessionView.ts`
 * follows for `SessionLike`): only the three methods a sheet needs are named
 * (`viewQuery`, `overview`, `findInView`), so a test double is a few lines and
 * no value is imported from `src`.
 */
import type { FindInViewResult, FindQuery, Overview, ViewQuery, ViewQueryResult } from 'vizfootprint/session';
import type { SheetColumn, SheetData, SheetFindAnswer, SheetFindRequest, SheetRefusal, SheetWindow, SheetWindowRequest } from './types.js';

/** The subset of an `InteractionSession` a sheet reads. */
export interface SheetSessionLike {
  viewQuery(query?: ViewQuery): Promise<ViewQueryResult> | ViewQueryResult;
  overview(): Promise<Overview> | Overview;
  /** WHERE IS THE NEXT MATCH — a read, like `viewQuery`. The session refuses an engine that cannot answer it, and that refusal rides through. */
  findInView(query: FindQuery): Promise<FindInViewResult> | FindInViewResult;
}

export interface SessionSheetOptions {
  /**
   * Default: the dashboard's default table. It may name a table an ACT cut as
   * readily as a declared one — a derived table is an ordinary table to the
   * session's view-query door, and a name that is not a table AT THIS CURSOR is
   * refused there, in the session's own words.
   */
  readonly table?: string;
  /** False when this table's engine cannot sort — then `refusal` is the sentence the headers show. */
  readonly sort?: boolean;
  /** Why sort is refused, when it is. */
  readonly sortRefusal?: string;
  /**
   * False when this table's engine cannot answer where the next match is — then
   * `findRefusal` is the sentence the find strip shows INSTEAD of an input.
   *
   * Default true, and honestly so: the session refuses an engine without a find
   * door in its own words (`unsupported-find`), so a host that does not know
   * which engine backs the table is not made to guess — the first Ctrl+F says.
   */
  readonly find?: boolean;
  /** Why find is refused, when the host already knows it is. */
  readonly findRefusal?: string;
}

/**
 * The window as the sheet's port states it.
 *
 * The `clauses` ride ALONG: the grid never draws them, but the export receipt
 * names them, and re-asking the session for them would make the receipt a
 * second reader of the same window (`src/session/README.md`, "Export is a read
 * that carries its address").
 */
function asWindow(answer: Extract<ViewQueryResult, { ok: true }>): SheetWindow {
  return {
    ok: true,
    columns: answer.columns,
    rows: answer.rows,
    rowIds: answer.rowIds,
    positional: answer.positional,
    ...(answer.key !== undefined ? { key: answer.key } : {}),
    count: answer.count,
    start: answer.start,
    version: answer.version,
    cursor: answer.cursor,
    clauses: answer.clauses,
    ...(answer.notJudged !== undefined ? { notJudged: answer.notJudged } : {}),
  };
}

/** The find as the sheet's port states it — a translation, never a second opinion (see `asWindow`). */
function asFound(answer: Extract<FindInViewResult, { ok: true }>): SheetFindAnswer {
  return {
    ok: true,
    position: answer.position,
    ...(answer.rowId !== undefined ? { rowId: answer.rowId } : {}),
    ...(answer.ordinal !== undefined ? { ordinal: answer.ordinal } : {}),
    matches: answer.matches,
    version: answer.version,
    cursor: answer.cursor,
  };
}

/** A thrown thing as a sentence — a data layer that breaks says so, and the grid shows it. */
export function threwSentence(error: unknown): string {
  return `the data layer threw: ${error instanceof Error ? error.message : String(error)}`;
}

export function sessionSheetData(session: SheetSessionLike, options: SessionSheetOptions = {}): SheetData {
  const canSort = options.sort ?? true;
  const canFind = options.find ?? true;
  return {
    capabilities: {
      sort: canSort,
      countKnown: true,
      edit: false,
      find: canFind,
      ...(canSort ? {} : { refusal: options.sortRefusal ?? 'this table\'s engine cannot sort — ask for the window in the table\'s own order' }),
      ...(canFind ? {} : { findRefusal: options.findRefusal ?? 'this table\'s engine cannot find — filter to fewer rows instead' }),
    },
    async columns(): Promise<readonly SheetColumn[]> {
      const overview = await session.overview();
      const table = options.table ?? overview.defaultTable;
      // WHY the Sources rows and not `overview.keys`: that map is the DEF's, and
      // a table an act cut was never in the def — its key was MINTED by the act,
      // from its one group column. The rows carry every table visible at the
      // cursor, declared or cut, each with the key it actually has.
      const key = overview.tables.find((row) => row.name === table)?.key;
      return (overview.columns[table] ?? []).map((facet) => ({
        name: facet.field,
        type: facet.type,
        ...(facet.role !== undefined ? { role: facet.role } : {}),
        ...(facet.field === key ? { key: true } : {}),
      }));
    },
    async rows(window: SheetWindowRequest, opts?: { readonly signal?: AbortSignal }): Promise<SheetWindow | SheetRefusal> {
      try {
        const answer = await session.viewQuery({
          ...(options.table !== undefined ? { table: options.table } : {}),
          ...(window.viewId !== undefined ? { viewId: window.viewId } : {}),
          ...(window.columns !== undefined ? { columns: window.columns } : {}),
          ...(window.sort !== undefined ? { sort: window.sort } : {}),
          offset: window.offset,
          limit: window.limit,
        });
        if (opts?.signal?.aborted === true) return { ok: false, reason: 'engine', rejected: 'this window was left behind by a newer one' };
        return answer.ok ? asWindow(answer) : { ok: false, reason: answer.reason, rejected: answer.rejected };
      } catch (error: unknown) {
        return { ok: false, reason: 'engine', rejected: threwSentence(error) };
      }
    },
    async find(ask: SheetFindRequest, opts?: { readonly signal?: AbortSignal }): Promise<SheetFindAnswer | SheetRefusal> {
      try {
        const answer = await session.findInView({
          ...(options.table !== undefined ? { table: options.table } : {}),
          ...(ask.viewId !== undefined ? { viewId: ask.viewId } : {}),
          ...(ask.columns !== undefined ? { columns: ask.columns } : {}),
          ...(ask.sort !== undefined ? { sort: ask.sort } : {}),
          text: ask.text,
          from: ask.from,
          direction: ask.direction,
        });
        // an aborted find is dropped for the same reason an aborted window is:
        // the person has typed on, and this answer is about a question they left
        if (opts?.signal?.aborted === true) return { ok: false, reason: 'engine', rejected: 'this find was left behind by a newer one' };
        return answer.ok ? asFound(answer) : { ok: false, reason: answer.reason, rejected: answer.rejected };
      } catch (error: unknown) {
        return { ok: false, reason: 'engine', rejected: threwSentence(error) };
      }
    },
  };
}
