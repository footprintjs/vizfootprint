import type { BuiltinAnalysisDecl } from '../names.js';
import type { CalculationKind, CalculationRecord } from './contract.js';

/**
 * A record of a kind that the page brings, as a definition and `declareAnalysis` take it. **Experimental.**
 *
 * ```ts
 * analyses: { next: analysisRecord(forecast, { name: 'next', column: 'cases' }) }
 * // the same as the data { builtin: 'forecast', name: 'next', column: 'cases' }
 * ```
 *
 * It is for TypeScript, and the options are checked against the kind. The types of a definition list the records of the library
 * and no others, so that code that reads one goes on compiling. This is the one place where another record gets past them.
 */
export function analysisRecord<R extends CalculationRecord>(kind: CalculationKind<R>, options: Omit<R, 'builtin'>): BuiltinAnalysisDecl {
  return { builtin: kind.builtin, ...options } as unknown as BuiltinAnalysisDecl;
}
