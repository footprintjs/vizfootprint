/**
 * THE MEASURES OF AN ACT, judged: one rule and one wording for every act that
 * takes `measures` ({@link ./aggregate.ts} and {@link ./rollup/index.ts}). The trees
 * themselves are the one judge's (`../../derive/judge.ts`); this file owns what a list of
 * them owes: at least one, each under a name of its own.
 */
import type { NamedColumn } from '../../data/types.js';
import { judgeColumnBeforeRows } from '../../derive/judge.js';
import { OPS_VERSION, type DeriveType, type Measure, type Over } from '../../derive/types.js';

/** The ACT's version sentence, one wording, said by the judges and thrown by the builds. `subject` is what the act calls itself. */
export const opsRefusal = (subject: string, ops: number): string => `${subject} is written against ops ${String(ops)}, and this build knows ops ${String(OPS_VERSION)}`;

/** Whose measures these are, in the words of its own refusals. */
export interface MeasuredAct {
  /** `an aggregate`, `a rollup`. */
  readonly act: string;
  /** What holds the columns the measures become: `the derived table`, `table "shelves"`. */
  readonly holder: string;
  /** The group every measure is judged over. */
  readonly over: Over;
  /** The group columns that land beside the measures, whose names no measure may take. */
  readonly groups: readonly string[];
}

/** A measure's name: a column that lands, so it may be neither empty, nor a group column, nor another measure's. */
function nameProblemOf(measure: Measure, act: MeasuredAct, named: Set<string>): string | undefined {
  if (measure.as.length === 0) return 'a measure lands as a column, so it needs a name — and this one is ""';
  if (act.groups.includes(measure.as)) return `the measure "${measure.as}" takes the name of a group column — ${act.holder} already has a column called that`;
  if (named.has(measure.as)) return `two measures are called "${measure.as}", and ${act.holder} can only hold one column of that name`;
  named.add(measure.as);
  return undefined;
}

/**
 * The measures, each judged by the ONE judge as an aggregate column over the
 * act's group. That is what refuses a measure that reads a non-group column
 * outside its reducers, a reducer inside a reducer, an op the grammar lacks,
 * and a column the table lacks, in the judge's own sentences. The measure's
 * name leads each sentence, so a person knows WHICH. `types` receives what each
 * sound measure comes to, under its name, where the columns can say it. An act
 * that may be judged before its table holds a row hands in what it was told
 * (`judgeColumnBeforeRows`).
 */
export function measureProblems(measures: readonly Measure[], act: MeasuredAct, table: string, columns: readonly NamedColumn[] | undefined, types: Map<string, DeriveType>): string[] {
  if (measures.length === 0) return [`${act.act} lands one column per measure, and this one declares none`];
  const problems: string[] = [];
  const named = new Set<string>();
  for (const measure of measures) {
    const naming = nameProblemOf(measure, act, named);
    if (naming !== undefined) problems.push(naming);
    // WHY this build's version and not the act's: the act's door refused a mismatch before any measure
    // was reached, so passing the act's here would only say the act's own fact once per measure.
    const judged = judgeColumnBeforeRows({ ops: OPS_VERSION, kind: 'aggregate', expr: measure.expr, over: act.over }, table, columns);
    if (judged.ok) {
      if (judged.type !== undefined) types.set(measure.as, judged.type);
    } else problems.push(`measure "${measure.as}": ${judged.problem}`);
  }
  return problems;
}
