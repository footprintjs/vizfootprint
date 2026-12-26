import { declaration, normalizeSchema, sameSource, textId, validateSelection } from '../data/profile/validate.js';
import type { ProfileSchema } from '../data/profile/types.js';
import { normalizeRankPlan } from '../data/rank/plan.js';
import type { RankPlan } from '../data/rank/types.js';

export interface RankAnalysisOptions {
  readonly schema: ProfileSchema; readonly plan: RankPlan;
  readonly operationId: string; readonly resultRef: string;
  readonly name?: string; readonly id?: string;
}

/** Same validation for a serializable builtin and the public factory; no rows or provider calls. */
export function normalizeRankAnalysisOptions(input: RankAnalysisOptions): RankAnalysisOptions {
  const schema = normalizeSchema(input.schema), plan = normalizeRankPlan(input.plan);
  sameSource(schema.source, plan.source); textId(input.operationId, 'operationId'); textId(input.resultRef, 'resultRef');
  if (input.id !== undefined) textId(input.id, 'rank analysis id');
  if (input.name !== undefined) textId(input.name, 'rank result table name');
  validateSelection({ kind: 'profile', version: 1, ops: plan.ops, source: plan.source, selectionRef: plan.selectionRef,
    ...(plan.where === undefined ? {} : { where: plan.where }), fields: [{ field: plan.metric, statistics: ['max'] }] }, schema);
  for (const key of plan.keys) if (!schema.columns.some(c => c.name === key && ['identifier', 'dimension'].includes(c.role))) throw new Error(`Rank key must be a declared identifier or dimension: ${key}`);
  return declaration({ schema, plan, operationId: input.operationId, resultRef: input.resultRef,
    ...(input.name === undefined ? {} : { name: input.name }), ...(input.id === undefined ? {} : { id: input.id }) });
}
