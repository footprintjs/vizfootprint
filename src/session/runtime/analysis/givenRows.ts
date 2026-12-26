import type { RuntimeSnapshot } from 'footprintjs';
import type { AnalysisOutput, RelatedRows } from '../../../analysis/index.js';
import { copyRow, isRejection, type Row } from '../../../data/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { isPlainContainer } from '../../../detach/index.js';
import type { AnalysisAct } from '../../namespaces.js';
import type { Placing } from '../../rowPlacement.js';
import type { LiveSession } from '../state.js';
import { allRows } from '../read/engine.js';
import { providerOf } from '../read/providers.js';
import { picksOn } from '../read/selections.js';
import { ownRowsHanded, plainCopies } from './handedRows.js';
import { placementFor } from './placement.js';
import { WHOLE } from './rows.js';

/** An act over rows that its call handed in. */
export interface GivenAct {
  readonly id: string;
  readonly analysis: RegisteredAnalysis;
  /** The table the rows were handed in for. */
  readonly table: string;
  readonly rows: readonly Row[];
  readonly related: RelatedRows;
  /** It cuts or fills a table, which a replay has to make again. */
  readonly leavesTable: boolean;
}

/** What a run answered, and where its values go. */
export interface Answered {
  readonly output: AnalysisOutput;
  readonly snapshot: RuntimeSnapshot | undefined;
  readonly placing: Placing | undefined;
}

/** The rows of the act's own table, and the commits of the picks they were read under. */
interface OwnRows {
  readonly rows: readonly Row[];
  readonly picks: readonly string[];
}

/** What the act's commit says of its rows, and the picks that `why` names for them: those that the table was read under, as once a saved session is opened. */
export interface RowsTold {
  readonly rows?: NonNullable<AnalysisAct['rows']>;
  readonly picks: readonly string[];
}

const GIVEN: RowsTold = { rows: 'given', picks: [] };

/**
 * HOW CAN A REPLAY MAKE THIS ACT AGAIN? (`AnalysisAct.rows`)
 *
 * No log carries the rows that an app hands in, and a replay reads the table. So it is asked here, where the act is made,
 * what the table has to do with those rows, and the commit says it:
 *
 * - They are the table's own, as they are. A replay that reads the table hands over the same: the commit says nothing.
 * - They are the table's own with some of its columns only, or in another order within the rows. The commit names their
 *   columns, and a replay hands over those.
 * - They are other rows. For a calculation of the library the answer is what counts. So it is made a second time, over the
 *   table's rows, and the commit says nothing where that gives the same: the table's rows in another order, or without
 *   the ones that count for nothing. For code nobody can say, and an app's code is not run twice to find out. Then the
 *   commit says that the rows were `'given'`, and no replay makes the act again.
 *
 * What code says it reads (`AnalysisDef.inputs`) decides nothing here, as nobody holds it to that. A calculation of the
 * library reads just those columns, so columns that it does not read may be left out without a word.
 *
 * Called before the run, and the question is asked after it. A table that has to be read for this is read beside the run,
 * and an act over that table's own rows waits for nothing else.
 */
export function givenRows(session: LiveSession, act: GivenAct): (answered: Answered) => RowsTold | Promise<RowsTold> {
  const { analysis, table } = act;
  const code = analysis.record === undefined;
  const handed = plainCopies(act.rows);
  const reads = new Set(analysis.def.inputs.map(({ column }) => column));
  const beside = analysis.def.produces === 'columns' ? undefined : ahead(ownRows(session, act));

  const told = (answered: Answered, own: OwnRows | undefined): RowsTold | Promise<RowsTold> => {
    if (own === undefined) return GIVEN;
    const { picks } = own;
    const owned = handed === undefined ? undefined : ownRowsHanded(handed, own.rows);
    if (owned !== undefined) {
      const same = (code ? owned.whole : !owned.leftOut.some((name) => reads.has(name))) && !leavesRowOut(answered, table);
      return { ...(same ? {} : { rows: { columns: owned.columns } }), picks };
    }
    return code ? GIVEN : sameOver(session, act, answered, own.rows).then((same) => (same ? { picks } : GIVEN), () => GIVEN);
  };
  return (answered) => {
    const { output, placing } = answered;
    // its columns land on the table itself, whose rows were read just now to place them (`./placement.ts`)
    if (output.as === 'columns' && output.table === table && placing !== undefined) return told(answered, { rows: placing.onto, picks: [] });
    const own = beside === undefined ? ownRows(session, act) : beside();
    return own instanceof Promise ? own.then((read) => told(answered, read)) : told(answered, own);
  };
}

/**
 * Did a row of the act's own table get no value? The values of rows that were handed in are placed by key, and a row whose
 * key is empty gets none. Read from the table, it would get one by its place. So a replay has to know that they were handed in.
 */
function leavesRowOut({ output, placing }: Answered, table: string): boolean {
  return output.as === 'columns' && output.table === table && placing !== undefined && placing.placement.missing > 0;
}

/** What a promise came to, without a wait where it is there already. */
function ahead<T>(promise: Promise<T>): () => T | Promise<T> {
  let settled: { readonly value: T } | undefined;
  void promise.then((value) => { settled = { value }; });
  return () => (settled === undefined ? promise : settled.value);
}

/**
 * The rows the act would have read, had its call brought none. `undefined` where nobody can say: there is no such table,
 * or its engine does not answer.
 *
 * An engine may hold far more rows than a page wants to load. So it is asked only for an act that leaves something behind,
 * and first how many rows there are: with another number than the app handed in, they are not read.
 */
async function ownRows(session: LiveSession, { analysis, table, rows, leavesTable }: GivenAct): Promise<OwnRows | undefined> {
  const provider = providerOf(session, table);
  const [inMemory, columns] = [provider?.engine === 'memory', analysis.def.produces === 'columns'];
  if (provider === undefined || !(inMemory || columns || leavesTable)) return undefined;
  try {
    const under = columns ? WHOLE : await picksOn(session, table);
    const clauses = under.map(({ clause }) => clause);
    if (!inMemory) {
      const counted = await session.ask(table, provider, clauses, { mode: 'count' });
      if (isRejection(counted) || counted.count !== rows.length) return undefined;
    }
    const own = await allRows(session, table, clauses);
    return 'rejected' in own ? undefined : { rows: own, picks: under.map(({ commit }) => commit) };
  } catch {
    return undefined; // an engine that throws has not said that these are its rows
  }
}

/** The same calculation over the table's own rows, as a replay makes it: is the answer the same? */
async function sameOver(session: LiveSession, { id, analysis, table, related }: GivenAct, answered: Answered, own: readonly Row[]): Promise<boolean> {
  const { result, snapshot } = await analysis.run(own.map(copyRow), { related }); // copies: the engine freezes what it is given
  if (!result.ok) return false;
  const placing = await placementFor(session, id, table, own, result.output, false);
  if (placing !== undefined && !('place' in placing)) return false;
  return textOf(valuesOf({ output: result.output, snapshot, placing })) === textOf(valuesOf(answered));
}

/** An answer's values: the columns as they lie on the rows they land on, a table's rows whatever their order, or the one value. */
function valuesOf({ output, snapshot, placing }: Answered): unknown {
  if (output.as === 'columns') {
    return Object.keys(output.columns).map((name) => {
      const values = snapshot!.sharedState[name] as readonly unknown[];
      return [name, placing === undefined ? values : placing.place(values)];
    });
  }
  if (output.as === 'table') return output.rows.map(textOf).sort();
  return output.as === 'scalar' ? output.value : output.features;
}

/** A value as text, each kind in its own way: a number and the text of that number are two values. It throws for one that does not show what it holds, as a `Set` does not: whether two of those are the same nobody can say here. */
function textOf(value: unknown): string {
  return JSON.stringify(value, function (this: Readonly<Record<string, unknown>>, name, held: unknown) {
    const cell = this[name]; // `held` is a date's text already
    if (cell instanceof Date) return `date ${cell.getTime()}`;
    if (typeof held === 'number') return `number ${numberText(held)}`;
    if (typeof held === 'bigint' || typeof held === 'string') return `${typeof held} ${held}`;
    if (typeof cell === 'object' && cell !== null && !isPlainContainer(cell) && Object.keys(cell).length === 0) throw new TypeError('a cell that does not show what it holds');
    return held;
  });
}

/** Rows in another order can give a sum another last digit, so a number counts to twelve digits. A larger whole number counts in full: it is a moment in time or a name, and the next one is another. */
function numberText(value: number): string {
  return Number.isInteger(value) && Math.abs(value) >= 1e12 ? String(value) : value.toPrecision(12);
}
