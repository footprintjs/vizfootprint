import { engineHere, loadEngine } from '../../analysis/engine/index.js';
import { calculation, type Calculation, type Making } from '../../def/builtin/calculations.js';
import type { BuiltinAnalysisDecl, BuiltinAnalysisName } from '../../def/builtin/names.js';

const load = (): Promise<unknown> | undefined => (engineHere() ? undefined : loadEngine());

/**
 * One calculation that runs as a flowchart, so the engine is loaded before the first one runs. `make` gets the record and what
 * the dashboard knows beside it: its relations, its declared keys and its words for a missing cell. A dashboard that declares none
 * hands none, and the act then refuses in a sentence, or, for the missing cells, counts `null` as missing and nothing else.
 */
export const recorded = <N extends BuiltinAnalysisName>(builtin: N, make: Making<Extract<BuiltinAnalysisDecl, { readonly builtin: N }>>['make']): Calculation<N> =>
  calculation(builtin, { make, load });
