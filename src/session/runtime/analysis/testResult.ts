import type { HypothesisSink } from '../../../analysis/index.js';
import { isPValue } from '../../../fdr/index.js';
import type { RegisteredAnalysis } from '../../../def/types.js';
import type { AnalysisCommit } from '../../types.js';

type Hypothesis = NonNullable<AnalysisCommit['hypothesis']>;

export interface TestResult {
  /** Handed to the run: takes the one result that a test reports. */
  readonly sink: HypothesisSink;
  /** After the run: the result, or `undefined` when none was reported. Throws what the sink refused. */
  readonly settled: () => Hypothesis | undefined;
}

/**
 * THE SINK JUDGES AND HOLDS; THE BUDGET IS SPENT AFTER THE RUN (`./perform.ts`).
 *
 * The sink is called from inside the analysis, while code this library did
 * not write is still running. It used to step the error budget right there,
 * so anything that happened next was too late to matter: a module that
 * reported a result and then threw had spent a step with no commit behind
 * it, and one that reported twice had spent two steps for one commit.
 *
 * So the sink only judges what it is handed and keeps ONE result:
 *  - a result from anything but a declared test is refused: it would spend a
 *    step the log has no record of, and a replay of that log would stand
 *    looser than this session;
 *  - a second result is refused — one declared test, one result;
 *  - a value that is not a p-value is refused (`defineAnalysis` already
 *    refuses its own judge's; a hand-written module is not built by it,
 *    and a `NaN` would spend budget on a number that can never reject).
 * A refusal is thrown from the sink and thrown again after the run, so a
 * module that swallows it cannot land the act as an ordinary analysis.
 */
export function testResult(id: string, kind: RegisteredAnalysis['kind']): TestResult {
  let held: Hypothesis | undefined;
  let refusal: Error | undefined;
  const refuse = (why: string): never => {
    refusal ??= new Error(`vizfootprint: analysis "${id}" ${why}`);
    throw refusal;
  };
  return {
    sink: (result) => {
      if (kind !== 'test') refuse(`reported a test result, but is declared as "${kind}", not as a test`);
      if (held !== undefined) refuse('reported a second test result — one declared test has one result');
      if (!isPValue(result.pValue)) refuse(`reported the p-value ${String(result.pValue)} — a p-value is a finite number in [0,1]`);
      held = result;
    },
    settled: () => {
      if (refusal !== undefined) throw refusal;
      return held;
    },
  };
}
