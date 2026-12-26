import type { BringOverDecl, RollupDecl } from './transforms.js';
import type { LayoutDecl } from './analyses.js';
import type { RelationEdge } from '../types.js';
// Each kind from its own file, never from `../../analysis/index.js`: what that door hands out brings the engine along.
import { bringOverAnalysis, type BringOverJoin } from '../../analysis/bringOver.js';
import { clusteringAnalysis, correlationAnalysis, groupByAnalysis, regressionAnalysis, type DataRow } from '../../analysis/builtins.js';
import { formulaAnalysis } from '../../analysis/formula.js';
import { layoutAnalysis } from '../../analysis/layout.js';
import { rankAnalysis } from '../../analysis/rank.js';
import type { AnalysisModule, AnalysisOutput } from '../../analysis/types.js';
import { declaredEnds, relationsFrom } from '../relations.js';
import type { BuiltinAnalysisDecl } from './names.js';
import { absenceOf, absenceRead, type BuiltinAnalysisContext } from './context.js';
import { validateBuiltinAnalysis, BuiltinAnalysisError } from './validate.js';
import { deepFreeze } from '../../detach/deepFreeze.js';
import { optionsOf } from './options.js';
import { deriveAnalysis, aggregateAnalysis, keyedColumnAnalysis, rollupAnalysis } from '../../derive/index.js';
import { relationFollowed } from '../../derive/rollup/relation.js';
import { cellOf } from '../../data/rowRecord.js';

/** The ties a `bringOver` record follows: one per declared relation pointing from its table at the related one. */
export function joinsFor(decl: BringOverDecl, relations: readonly RelationEdge[]): BringOverJoin[] {
  return relationsFrom(relations, decl.table, decl.from).map((r) => ({ column: r.from.column, key: r.to.column }));
}

/** The ties a `rollup` record may follow: the same edges read from the other side, one per declared relation pointing at its table. */
export function tiesFor(decl: RollupDecl, relations: readonly RelationEdge[] = []): BringOverJoin[] {
  return relationsFrom(relations, decl.from, decl.table).map((r) => ({ column: r.from.column, key: r.to.column }));
}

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
export function settledRecord(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): BuiltinAnalysisDecl {
  switch (decl.builtin) {
    case 'rollup': {
      const { by = relationFollowed(undefined, tiesFor(decl, context.relations))?.column, ...said } = decl;
      return by === undefined ? decl : { ...said, by };
    }
    case 'formula':
    case 'clustering':
    case 'derive': {
      const { table = context.table, ...said } = decl;
      return decl.table !== undefined || table === undefined ? decl : { ...said, table };
    }
    // every other kind names its table, has a default of its own (a layout's `nodes`), or lands no column
    default:
      return decl;
  }
}

/** The ends the relations of this layout's edges declare, when they declare them (law 8: both or neither). */
export function endsFor(decl: LayoutDecl, relations: readonly RelationEdge[]): { readonly ends?: { readonly source: string; readonly target: string } } {
  const ends = declaredEnds(relations, decl.edges ?? 'edges', decl.table ?? 'nodes');
  return ends === undefined ? {} : { ends: { source: ends.source, target: ends.target } };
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
  judgeBuiltin(decl);
  return buildJudged(decl, context);
}

function judgeBuiltin(decl: unknown): void {
  const problems: string[] = [];
  validateBuiltinAnalysis(decl, 'builtin analysis', problems);
  if (problems.length > 0) throw new BuiltinAnalysisError(problems);
}

/**
 * A record DETACHED from whoever handed it in: judged first (the judge never
 * runs a getter), then copied with `structuredClone` and frozen to the bottom.
 * The copy is the declaration in force — what the analysis is built from, what
 * every commit of it carries and what a replay rebuilds — so a caller that
 * keeps its object and changes it afterwards (a keyed column's `values`, a
 * receipt's `parameters`) changes nothing any act ran or any commit says.
 */
export function detachedRecord(decl: BuiltinAnalysisDecl): BuiltinAnalysisDecl {
  judgeBuiltin(decl);
  let copy: BuiltinAnalysisDecl;
  try {
    copy = structuredClone(decl);
  } catch (error) {
    throw new BuiltinAnalysisError([`builtin analysis cannot be copied as data: ${String(error)}`]);
  }
  return deepFreeze(copy);
}

/** A record {@link detachedRecord} judged and copied, built without judging it again. */
export function buildDetached(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext = {}): AnalysisModule<readonly DataRow[], AnalysisOutput> {
  return buildJudged(decl, context);
}

function buildJudged(decl: BuiltinAnalysisDecl, context: BuiltinAnalysisContext): AnalysisModule<readonly DataRow[], AnalysisOutput> {
  // `builtin` names the factory; every OTHER key is that factory's own option,
  // which is what makes this a rest-spread rather than a per-field copy.
  switch (decl.builtin) {
    case 'groupBy':
      return groupByAnalysis(optionsOf(decl));
    case 'correlation':
      return correlationAnalysis(optionsOf(decl));
    case 'regression':
      return regressionAnalysis(optionsOf(decl));
    case 'clustering':
      return clusteringAnalysis(optionsOf(decl));
    case 'formula':
      return formulaAnalysis(optionsOf(decl));
    // The second builtin whose options are NOT the record alone: the absence
    // vocabulary comes from the def's own table declaration. A table that
    // declares none passes none, and the walker's law is then the first half of
    // itself — `null` is absent, and nothing else is.
    case 'derive': {
      const absence = absenceRead(decl, context);
      return deriveAnalysis({ ...optionsOf(decl), ...(absence !== undefined ? { absence } : {}) });
    }
    case 'rank':
      return rankAnalysis(optionsOf(decl));
    case 'aggregate': {
      const absence = absenceRead(decl, context);
      return aggregateAnalysis({ ...optionsOf(decl), ...(absence !== undefined ? { absence } : {}) });
    }
    case 'layout':
      return layoutAnalysis({ ...optionsOf(decl), ...endsFor(decl, context.relations ?? []) });
    // The one builtin whose options are NOT the record alone: the joins come
    // from the def's relations, and an empty list is a refusal the analysis
    // itself makes, in a sentence, when the act is declared.
    case 'bringOver':
      return bringOverAnalysis({ ...optionsOf(decl), joins: joinsFor(decl, context.relations ?? []) });
    // …and its mirror, which also reads the other table's silences: the measures are over that table.
    case 'rollup': {
      const absence = absenceOf(context, decl.from);
      return rollupAnalysis({ ...optionsOf(decl), joins: tiesFor(decl, context.relations), ...(absence !== undefined ? { absence } : {}) });
    }
    // The third: the join column is the def's declared key. A table that declares
    // none passes none, and the act refuses in a sentence when it is declared.
    case 'keyedColumn': {
      const key = context.keys === undefined ? undefined : (cellOf(context.keys, decl.table) as string | undefined);
      return keyedColumnAnalysis({ ...optionsOf(decl), ...(key !== undefined ? { key } : {}) });
    }
  }
}
