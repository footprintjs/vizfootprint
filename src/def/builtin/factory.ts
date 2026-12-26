// Each kind from its own file, never from `../../analysis/index.js`: what that door hands out brings the engine along.
import { bringOverAnalysis } from '../../analysis/bringOver.js';
import { clusteringAnalysis, correlationAnalysis, groupByAnalysis, regressionAnalysis, type DataRow } from '../../analysis/builtins.js';
import { formulaAnalysis } from '../../analysis/formula.js';
import { layoutAnalysis } from '../../analysis/layout.js';
import { rankAnalysis } from '../../analysis/rank.js';
import type { AnalysisModule, AnalysisOutput } from '../../analysis/types.js';
import { madeBy } from './brought/index.js';
import type { KindFacts } from './kind.js';
import { BUILT_IN_KINDS, type Kinds } from './kinds/index.js';
import { onItsTable } from './kinds/shared.js';
import type { BuiltinAnalysisDecl, BuiltinAnalysisName } from './names.js';
import { absenceOf, absenceRead, keyOf, type BuiltinAnalysisContext } from './context.js';
import { judgeRecord, BuiltinAnalysisError } from './validate.js';
import { deepFreeze } from '../../detach/deepFreeze.js';
import { optionsOf } from './options.js';
import { endsFor, joinsFor, tiesFor } from './ties.js';
import { deriveAnalysis, aggregateAnalysis, keyedColumnAnalysis, rollupAnalysis } from '../../derive/index.js';

/**
 * The record with what this dashboard settles for it written in, so the commit says it
 * and a session saved today replays the same.
 *
 * - The relation a rollup follows, where it did not say and only one points at its
 *   table. `by` only NAMES a declared relation: a replay finds it among the
 *   dashboard's own, or files a gap.
 * - The table its column is written into, where an ACT brings the record, it names none
 *   and the dashboard declares no table `data` (`./context.ts` · `unnamedTable`). No other
 *   record is given one: it is the bytes it always was.
 *
 * What is written goes last, and `by` whoever wrote it. Two records are one declaration
 * when their text is the same (`../../session/runtime/analysis/declaration.ts`), so a
 * definition that starts to say `by` still declares what its saved sessions ran.
 */
export function settledRecord(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext, kinds: Kinds): BuiltinAnalysisDecl {
  const kind = kinds.of(decl);
  if (kind.settled !== undefined) return kind.settled(decl, context);
  return mayNameNoTable(kind) ? (onItsTable(decl as { readonly table?: string }, context) as BuiltinAnalysisDecl) : decl;
}

/** Its records may leave out which table their columns are for, and the kind has none of its own. */
function mayNameNoTable({ lands, ownTable, takes }: KindFacts): boolean {
  return lands === 'columns' && ownTable === undefined && Object.hasOwn(takes.optional, 'table');
}

/**
 * Resolve a builtin record to its factory. Judged first — a malformed record
 * throws {@link BuiltinAnalysisError} with every problem, rather than reaching
 * a factory that would throw something less specific (or nothing at all until
 * the analysis ran).
 *
 * `context` carries what the record cannot say (the def's relations). It is
 * optional because most builtins never look at it, and because a caller
 * building one analysis by hand has no dashboard to take it from.
 */
export function buildBuiltinAnalysis(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext = {}): AnalysisModule<readonly DataRow[], AnalysisOutput> {
  judgeBuiltin(decl, BUILT_IN_KINDS);
  return buildJudged(decl, context, BUILT_IN_KINDS);
}

function judgeBuiltin(decl: unknown, kinds: Kinds): void {
  const problems: string[] = [];
  judgeRecord(decl, 'builtin analysis', problems, kinds);
  if (problems.length > 0) throw new BuiltinAnalysisError(problems);
}

/**
 * A record DETACHED from whoever handed it in: judged first (a kind of the
 * library never runs a getter for that), then copied with `structuredClone` and frozen to the bottom.
 * The copy is the declaration in force — what the analysis is built from, what
 * every commit of it carries and what a replay rebuilds — so a caller that
 * keeps its object and changes it afterwards (a keyed column's `values`, a
 * receipt's `parameters`) changes nothing any act ran or any commit says.
 */
export function detachedRecord(decl: BuiltinAnalysisDecl, kinds: Kinds): BuiltinAnalysisDecl {
  judgeBuiltin(decl, kinds);
  let copy: BuiltinAnalysisDecl;
  try {
    copy = structuredClone(decl);
  } catch (error) {
    throw new BuiltinAnalysisError([`builtin analysis cannot be copied as data: ${String(error)}`]);
  }
  return deepFreeze(copy);
}

/** A record {@link detachedRecord} judged and copied, built without judging it again. */
export function buildDetached(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext, kinds: Kinds): AnalysisModule<readonly DataRow[], AnalysisOutput> {
  return buildJudged(decl, context, kinds);
}

type Made = AnalysisModule<readonly DataRow[], AnalysisOutput>;

/**
 * How each kind of the library is made. `builtin` names the factory; every OTHER key is that factory's own option, which is what makes
 * this a rest-spread rather than a per-field copy. What a record cannot say comes from the dashboard: its relations, its
 * declared keys and its words for a missing cell. A dashboard that declares none passes none, and the act then refuses in a
 * sentence when it is declared, or, for the missing cells, keeps the first half of the law: `null` is absent, nothing else is.
 */
export const MAKERS: { readonly [K in BuiltinAnalysisName]: (record: Extract<BuiltinAnalysisDecl, { readonly builtin: K }>, context: BuiltinAnalysisContext) => Made } = {
  groupBy: (record) => groupByAnalysis(optionsOf(record)),
  correlation: (record) => correlationAnalysis(optionsOf(record)),
  regression: (record) => regressionAnalysis(optionsOf(record)),
  clustering: (record) => clusteringAnalysis(optionsOf(record)),
  formula: (record) => formulaAnalysis(optionsOf(record)),
  rank: (record) => rankAnalysis(optionsOf(record)),
  derive(record, context) {
    const absence = absenceRead(record, context);
    return deriveAnalysis({ ...optionsOf(record), ...(absence !== undefined ? { absence } : {}) });
  },
  aggregate(record, context) {
    const absence = absenceRead(record, context);
    return aggregateAnalysis({ ...optionsOf(record), ...(absence !== undefined ? { absence } : {}) });
  },
  layout: (record, { relations = [] }) => layoutAnalysis({ ...optionsOf(record), ...endsFor(record, relations) }),
  bringOver: (record, { relations = [] }) => bringOverAnalysis({ ...optionsOf(record), joins: joinsFor(record, relations) }),
  // the mirror of `bringOver`, which also reads the other table's silences: the measures are over that table
  rollup(record, context) {
    const absence = absenceOf(context, record.from);
    return rollupAnalysis({ ...optionsOf(record), joins: tiesFor(record, context.relations), ...(absence !== undefined ? { absence } : {}) });
  },
  keyedColumn(record, context) {
    const key = keyOf(context, record.table);
    return keyedColumnAnalysis({ ...optionsOf(record), ...(key !== undefined ? { key } : {}) });
  },
};

/** A kind that the page brought makes its own, and is held to what it says of itself (`./brought/`). */
function buildJudged(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext, kinds: Kinds): Made {
  const brought = kinds.brought(decl.builtin);
  if (brought !== undefined) {
    const made = madeBy(brought, decl, context);
    if ('problem' in made) throw new BuiltinAnalysisError([made.problem]);
    return made;
  }
  return (MAKERS[decl.builtin] as (record: BuiltinAnalysisDecl, context: BuiltinAnalysisContext) => Made)(decl, context);
}
