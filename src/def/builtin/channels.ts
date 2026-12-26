import type { OutputChannel } from '../../analysis/types.js';
import type { BuiltinAnalysisName } from './names.js';

/**
 * WHICH CHANNEL the factory of each record produces — the one thing about a builtin a reader needs BEFORE anything is
 * built: only a `table`-channel act may fill a declared table (`../actFilled.ts`), and a saved session is read without
 * building an act at all.
 *
 * A second place the channel is written down, and therefore a second place it could drift: the factory itself declares it
 * (`produces:` in `../../analysis/*.ts`). The pin is a test, not a comment — `../builtinAnalyses.test.ts` builds every name
 * in `BUILTIN_ANALYSES` and compares its module's `def.produces` with this one.
 */
const CHANNELS: Readonly<Record<BuiltinAnalysisName, OutputChannel>> = Object.freeze({
  groupBy: 'table',
  correlation: 'scalar',
  regression: 'geometry',
  clustering: 'columns',
  formula: 'columns',
  layout: 'columns',
  bringOver: 'columns',
  derive: 'columns',
  aggregate: 'table',
  rank: 'table',
  keyedColumn: 'columns',
  rollup: 'columns',
});

/** The channel a builtin record's factory produces. */
export function builtinChannel(name: BuiltinAnalysisName): OutputChannel {
  return CHANNELS[name];
}
