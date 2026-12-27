import { provideEngine } from './engine/index.js';
import * as parts from './engine/parts.js';
import type { DataRow } from './statistics/index.js';
import type { DefinedAnalysis } from './making/index.js';
import type { AnalysisOutput } from '../analysis/types.js';
import { broughtFrom } from '../def/builtin/calculations.js';
import type { BuiltinAnalysisContext } from '../def/builtin/context.js';
import type { BuiltinAnalysisDecl } from '../def/builtin/names.js';
import { judgeRecord } from '../def/builtin/record.js';
import { allCalculations } from './all.js';

// With the engine in the same download, as every ready-made calculation an app makes itself (`./making/readyMade.ts`).
provideEngine(parts);

/**
 * The calculation a builtin record names, ready to run. A malformed record throws a `BuiltinAnalysisError` that lists
 * every problem. `context` carries what the record cannot say (the definition's relations); most builtins never look at it.
 */
export function buildBuiltinAnalysis(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext = {}): DefinedAnalysis<readonly DataRow[], AnalysisOutput> {
  judgeRecord(decl);
  return broughtFrom(allCalculations).get(decl.builtin)!.make(decl, context) as DefinedAnalysis<readonly DataRow[], AnalysisOutput>; // each of the twelve is made with `defineAnalysis`
}
