import type { RuntimeSnapshot } from 'footprintjs';
import type { AnalysisOutput, RelatedRows } from '../../../analysis/index.js';
import { copyRow, isRejection, type Row } from '../../../data/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import { sameRows, type Placing } from '../../rowPlacement.js';
import type { LiveSession } from '../state.js';
import { derivedAt } from '../read/derived.js';
import { allRows } from '../read/engine.js';
import { providerOf } from '../read/providers.js';
import { picksOn } from '../read/selections.js';
import { heldRow } from './heldRows.js';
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

/** Yes, and the picks that the table was read under for it: `why` names them, as it will once a saved session is opened. Or no. */
export type TableAnswer = readonly string[] | undefined;

/**
 * DOES THE TABLE GIVE THIS ANSWER TOO? (`AnalysisAct.rows`)
 *
 * No log carries the rows that an app hands in. A replay reads the table, so it can make such an act again only where the
 * table gives the same answer. That is asked here, where the act is made, and its commit says when it does not:
 *
 * - The rows are the table's own, cell for cell and in its order. Yes, for code too.
 * - Other rows, and a calculation of the library. It is made a second time, over the table's rows, and the two answers
 *   are compared. So the table's rows in another order, or without the ones that count for nothing, still say yes.
 * - Other rows, and code. No: nobody can say, and an app's code is not run twice to find out.
 *
 * Called before the run, and the question is asked after it. Code may write on the rows it is handed, so they are kept
 * as they were. A table that has to be read for this is read beside the run, and an act over that table's own rows waits
 * for nothing else.
 */
export function givenRows(session: LiveSession, act: GivenAct): (answered: Answered) => TableAnswer | Promise<TableAnswer> {
  const { analysis, table } = act;
  const code = analysis.record === undefined;
  const handed = code ? asHanded(act.rows) : act.rows;
  const beside = analysis.def.produces === 'columns' ? undefined : ahead(ownRows(session, act));

  const judge = (answered: Answered, own: OwnRows | undefined): TableAnswer | Promise<TableAnswer> => {
    if (own === undefined || handed === undefined) return undefined;
    const said = (same: boolean): TableAnswer => (same ? own.picks : undefined);
    if (code) return said(sameRows(handed, own.rows, landedSince(session, act)));
    return sameRows(handed, own.rows) ? own.picks : sameOver(session, act, answered, own.rows).then(said, () => undefined);
  };
  return (answered) => {
    const { output, placing } = answered;
    // its columns land on the table itself, whose rows were read just now to place them (`./placement.ts`): without a
    // placing the rows are a keyless table's own, or there is no such table
    if (output.as === 'columns' && output.table === table) {
      if (placing === undefined) return session.tablesAt().includes(table) ? [] : undefined;
      return judge(answered, { rows: placing.onto, picks: [] });
    }
    const own = beside === undefined ? ownRows(session, act) : beside();
    return own instanceof Promise ? own.then((read) => judge(answered, read)) : judge(answered, own);
  };
}

/** The rows as they were before the app's code ran, or `undefined` for a list that cannot be read here. */
function asHanded(rows: readonly Row[]): readonly Row[] | undefined {
  try {
    return Array.from(rows, heldRow);
  } catch {
    return undefined;
  }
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
    const { clauses, commits } = columns ? WHOLE : await picksOn(session, table);
    if (!inMemory) {
      const counted = await session.ask(table, provider, clauses, { mode: 'count' });
      if (isRejection(counted) || counted.count !== rows.length) return undefined;
    }
    const own = await allRows(session, table, clauses);
    return 'rejected' in own ? undefined : { rows: own, picks: commits };
  } catch {
    return undefined; // an engine that throws has not said that these are its rows
  }
}

/** The columns that other steps landed on the table and that this code does not say it reads: the app's own list of rows never holds them. */
function landedSince(session: LiveSession, { analysis, table }: GivenAct): ReadonlySet<string> {
  const reads = new Set(analysis.def.inputs.map(({ column }) => column));
  return new Set([...derivedAt(session, table).keys()].filter((name) => !reads.has(name)));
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

/** A value as text. Rows in another order can give a sum another last digit, so a number counts to twelve digits. */
function textOf(value: unknown): string {
  return JSON.stringify(value, (_, held: unknown) => (typeof held === 'number' ? held.toPrecision(12) : typeof held === 'bigint' ? `${held}n` : held));
}
