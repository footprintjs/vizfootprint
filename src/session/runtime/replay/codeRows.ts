import type { AnalysisRunInput } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import type { LiveSession } from '../state.js';
import { branchPath } from '../navigation/lineage.js';
import { columnsGoneAt, derivedAt, type NotMadeName } from '../read/derived.js';

/** What code is run over in a replay, and what it asked for there that is not here. */
export interface WatchedInput extends AnalysisRunInput {
  /** The first missing column whose cell the code asked for, or `undefined`: it asked for none. */
  readonly asked: () => NotMadeName | undefined;
}

/**
 * THE ROWS THAT CODE GETS WHERE A COLUMN IS NOT HERE (`./notMade.ts`).
 *
 * Code says which columns it reads (`AnalysisDef.inputs`) and nobody holds it to that. Taken at its word, code that says
 * too little would compute over cells that are empty only because an older answer is missing, and its wrong values would
 * land without a word. So it is not asked. Each missing column is on its rows, where it was, as a cell without a value
 * that notes who asks for it. Code that asks is not made again. Code that does not ask gets the answer it always got.
 *
 * To copy a row is to ask for each of its cells. Code that copies its rows first is not made again either, though it may
 * never look at that column: nobody can tell from here.
 *
 * `columns`: the ones that the rows had where the act was made, for an act whose commit names them (`AnalysisAct.rows`).
 */
export function watchedInput(session: LiveSession, table: string, { rows, related }: AnalysisRunInput, columns: readonly string[] | undefined): WatchedInput {
  if (session.notMade.length === 0) return { rows, related, asked: () => undefined };
  let first: NotMadeName | undefined;
  const watched = (on: string, own: readonly Row[], had?: readonly string[]): readonly Row[] => {
    const gone = [...columnsGoneAt(session, on).values()];
    if (gone.length === 0) return own;
    const cells = new Map(gone.map((missing) => [missing.name, noting(missing.name, () => { first ??= missing; })]));
    const inOrder = had === undefined ? asLanded(session, on, gone) : () => had;
    return own.map((row) => {
      const names = inOrder(row).filter((name) => cells.has(name) || Object.hasOwn(row, name));
      return Object.defineProperties(Object.create(OF_A_REPLAY), Object.fromEntries(names.map((name) => [name, cells.get(name) ?? Object.getOwnPropertyDescriptor(row, name)!]))) as Row;
    });
  };
  return { rows: watched(table, rows, columns), related: Object.fromEntries(Object.entries(related).map(([on, own]) => [on, watched(on, own)])), asked: () => first };
}

/** The names of a row with the missing ones among them. A table takes each new column after the ones it has, so a missing one stands before the first that landed after it. */
function asLanded(session: LiveSession, table: string, gone: readonly NotMadeName[]): (row: Row) => readonly string[] {
  const steps = new Map(branchPath(session, session._cursor).map(({ id }, at) => [id, at]));
  const landed = [...gone, ...derivedAt(session, table).values()].sort((a, b) => steps.get(a.commitId)! - steps.get(b.commitId)!).map(({ name }) => name);
  const all = new Set(landed);
  return (row) => [...Object.keys(row).filter((name) => !all.has(name)), ...landed];
}

/** FootPrintJS copies plain rows, and so asks for every cell itself. It hands on a row of another kind as it is. */
const OF_A_REPLAY: object = Object.freeze(Object.create(Object.prototype) as object);

/** A cell that has no value and notes who asks for it. Written on, it is a cell like any other. */
function noting(name: string, asked: () => void): PropertyDescriptor {
  return {
    enumerable: true,
    configurable: true,
    get: () => { asked(); },
    set(value: unknown) { Object.defineProperty(this, name, { value, enumerable: true, configurable: true, writable: true }); },
  };
}
