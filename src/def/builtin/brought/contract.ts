import type { AnalysisModule, AnalysisOutput } from '../../../analysis/types.js';
import type { BuiltinAnalysisContext } from '../context.js';
import type { KindFacts } from '../kind.js';

/** A calculation as data: the name of its kind, and the options of that kind beside it. */
export interface CalculationRecord {
  readonly builtin: string;
  /** Absent, it is the name that the calculation is declared under. */
  readonly id?: string;
}

/**
 * A KIND OF CALCULATION THAT A PAGE BRINGS, beside the ones of the library. **Experimental.** The shape may still change in a
 * minor release.
 *
 * Hand it to every door that reads a definition or a log: `buildDashboard(def, { analyses: [forecast] })`. From then on a record
 * `{ builtin: 'forecast', … }` works like one of the library's own: in the definition, in `declareAnalysis`, for an assistant,
 * and when a saved session is opened again. One that has the name of a kind of the library takes its place.
 *
 * - It is data, so it never holds what only this page knows. A saved session carries the record, and `make` is asked again when it
 *   is opened. The same rows must then give the same answer.
 * - Every question but `takes` is asked only for a record that `takes` lets in.
 * - What it says and what `make` hands out must agree: the channel, the columns it reads, the names that land. Where they do not,
 *   the act throws and nothing of it lands.
 * - Its calculation is handed copies of the rows, with the columns that it says it reads and no others. It only reads them: a list
 *   or an object in a cell is the page's own, and not a copy.
 */
export type CalculationKind<R extends CalculationRecord = CalculationRecord> = KindFacts<R> & {
  /** The calculation of a record, as `defineAnalysis` makes one. `context` is what the dashboard knows and the record does not say. */
  make(record: R, context: BuiltinAnalysisContext): AnalysisModule<any, AnalysisOutput>; // eslint-disable-line @typescript-eslint/no-explicit-any -- each kind has rows of its own type
};

/** What every door that reads a definition is told beside it. */
export interface BringsAnalyses {
  /** The kinds of calculation that this page brings ({@link CalculationKind}). Absent, there are those of the library. **Experimental.** */
  readonly analyses?: readonly CalculationKind[];
}
