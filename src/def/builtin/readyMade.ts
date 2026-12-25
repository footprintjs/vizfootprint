import { provideEngine } from '../../analysis/engine/index.js';
import * as parts from '../../analysis/engine/parts.js';
import { buildBuiltinAnalysis as build } from './factory.js';

// With the engine in the same download, as every ready-made calculation an app makes itself (`../../analysis/readyMade.ts`).
provideEngine(parts);

/**
 * The calculation a builtin record names, ready to run. A malformed record throws a `BuiltinAnalysisError` that lists
 * every problem. `context` carries what the record cannot say (the definition's relations); most builtins never look at it.
 */
export const buildBuiltinAnalysis: typeof build = (decl, context) => build(decl, context);
