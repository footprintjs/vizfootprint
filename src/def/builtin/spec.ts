import { type LayoutAlgorithm, type OutputChannel, parseFormula } from '../../analysis/index.js';
import { LAYOUT_OWN_OPTIONS, layoutOptionProblems } from '../../analysis/layout/options.js';
import type { BuiltinAnalysisName } from './names.js';
import { normalizeRankAnalysisOptions, type RankAnalysisOptions } from '../../analysis/rank.js';

/** What an option must be. Thirteen kinds is all the builtins need. */
export type OptionType = 'string' | 'count' | 'whole' | 'side' | 'columnType' | 'algorithm' | 'names' | 'tree' | 'node' | 'groupBy' | 'measures' | 'pairs' | 'receipt';

export interface BuiltinSpec {
  readonly required: Readonly<Record<string, OptionType>>;
  readonly optional: Readonly<Record<string, OptionType>>;
  /**
   * WHICH CHANNEL the factory this record names produces — the one thing about
   * a builtin a reader needs BEFORE anything is built (`../actFilled.ts`: only
   * a `table`-channel act may fill a declared table, and the def door says so
   * without running a factory).
   *
   * A second place the channel is written down, and therefore a second place it
   * could drift: the factory itself declares it (`produces:` in
   * `../../analysis/*.ts`). The pin is a test, not a comment —
   * `builtinAnalyses.test.ts` builds every name in {@link BUILTIN_ANALYSES}
   * and compares its module's `def.produces` with this column.
   */
  readonly channel: OutputChannel;
  /**
   * Anything about this builtin the type table cannot say. One builtin has
   * such a thing: a formula's `expression` must PARSE, and refusing it here —
   * with the same sentence the grammar would give — is what keeps a mistyped
   * formula a sentence rather than a throw from a factory.
   */
  readonly judge?: (decl: Record<string, unknown>, where: string, problems: string[]) => void;
}

/**
 * The ONE table: which options each builtin takes, and what each must be.
 * The validator and the constructor below both read it, so a record the
 * validator accepts is a record the constructor can build.
 */
export const SPECS: Readonly<Record<BuiltinAnalysisName, BuiltinSpec>> = Object.freeze({
  rank: { channel: 'table', required: { schema: 'node', plan: 'node', operationId: 'string', resultRef: 'string' }, optional: { name: 'string', id: 'string' },
    judge: (decl, where, problems) => {
      try { normalizeRankAnalysisOptions(decl as unknown as RankAnalysisOptions); }
      catch (error) { problems.push(`${where}: ${(error as Error).message}`); } // every refusal on this path is an Error (`../../data/profile/validate.ts` · `invalid`, `../../analysis/rank.ts`)
    },
  },
  groupBy: { channel: 'table', required: { by: 'string', measure: 'string' }, optional: { name: 'string', id: 'string' } },
  correlation: { channel: 'scalar', required: { x: 'string', y: 'string' }, optional: { id: 'string', branchId: 'string' } },
  regression: { channel: 'geometry', required: { x: 'string', y: 'string' }, optional: { layer: 'string', minPoints: 'count', id: 'string' } },
  clustering: { channel: 'columns', required: { column: 'string', k: 'whole' }, optional: { table: 'string', outColumn: 'string', id: 'string' } },
  formula: {
    channel: 'columns',
    required: { expression: 'string', name: 'string' },
    optional: { table: 'string', type: 'columnType', id: 'string' },
    judge: (decl, where, problems) => {
      // Only when it IS a string: a missing or empty `expression` is already a
      // sentence from the table above, and a second one about the same field
      // would be noise.
      if (typeof decl['expression'] !== 'string' || decl['expression'].length === 0) return;
      const parsed = parseFormula(decl['expression']);
      if (!parsed.ok) problems.push(`${where}.expression is not a formula: ${parsed.problem}`);
    },
  },
  layout: {
    channel: 'columns',
    required: { algo: 'algorithm' },
    optional: {
      table: 'string',
      edges: 'string',
      key: 'string',
      from: 'string',
      to: 'string',
      seed: 'count',
      iterations: 'whole',
      width: 'side',
      height: 'side',
      row: 'string',
      column: 'string',
      xColumn: 'string',
      yColumn: 'string',
      id: 'string',
    },
    judge: (decl, where, problems) => {
      // Only when it IS one: any other `algo` is already a sentence from the table above.
      const algo = decl['algo'] as LayoutAlgorithm;
      if (!Object.hasOwn(LAYOUT_OWN_OPTIONS, algo)) return;
      for (const [option, problem] of layoutOptionProblems(algo, LAYOUT_OWN_OPTIONS[algo], decl)) problems.push(`${where}.${option} ${problem}`);
    },
  },
  derive: {
    // No `absence` option, for `bringOver`'s reason: the absence vocabulary is
    // the def's, and a record that could name its own would name one nobody
    // declared. The TREE is checked for shape here and judged against the
    // table's columns at the session's door, where the columns are known.
    // `column` carries the whole declaration, `over` included: the group is part
    // of what a column IS, not a second option beside it.
    channel: 'columns',
    required: { name: 'string', column: 'tree' },
    optional: { table: 'string', id: 'string', receipt: 'receipt' },
  },
  keyedColumn: {
    // The derive record's twin, and it names no key for `bringOver`'s reason: the
    // join column is the def's to declare (`data[table].key`). The pairs are judged
    // whole here, as data — they need no table to be judged. The table is
    // REQUIRED: the key is declared per table, so the record names which.
    channel: 'columns',
    required: { name: 'string', values: 'pairs', table: 'string' },
    optional: { id: 'string', receipt: 'receipt' },
  },
  aggregate: {
    // The derive record's twin, and it names no absence and no relation for the
    // same reason: both are the def's to state. The measures and the filter are
    // checked for SHAPE here and judged against the parent's columns at the
    // session's door, where the columns are known.
    channel: 'table',
    required: { name: 'string', ops: 'whole', groupBy: 'groupBy', measures: 'measures' },
    optional: { table: 'string', where: 'node', id: 'string' },
  },
  bringOver: {
    channel: 'columns',
    required: { table: 'string', from: 'string', columns: 'names' },
    // No `joins` option: which ties are followed is read off the declared
    // relations, never typed in. A record that could name its own join could
    // name one nobody declared, and the relation would stop being the permission.
    optional: { id: 'string' },
  },
  rollup: {
    // No `joins` option, for `bringOver`'s reason: `by` picks among the declared relations and
    // makes none. The trees are checked for SHAPE
    // here and judged against the columns of `from` at the session's door.
    channel: 'columns',
    required: { table: 'string', from: 'string', measures: 'measures' },
    optional: { by: 'string', where: 'node', ops: 'whole', id: 'string' },
  },
});
