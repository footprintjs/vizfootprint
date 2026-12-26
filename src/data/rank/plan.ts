import { declaration, invalid, normalizePlan, positiveLimit, record, textId } from '../profile/validate.js';
import type { RankLimits, RankPlan } from './types.js';

export const RANK_DEFAULT_LIMITS = Object.freeze({ maxScannedRows: 100_000, maxRetainedRows: 100_000, maxRetainedCharacters: 1_000_000, maxResultBytes: 131_072 });
const MAX = { maxScannedRows: 1_000_000, maxRetainedRows: 100_000, maxRetainedCharacters: 8_000_000, maxResultBytes: 1_048_576 };

/** Shared with the native builtin's declaration judge. No source is read here. */
export function normalizeRankPlan(input: RankPlan): RankPlan {
  const p = record(declaration(input), ['kind', 'version', 'ops', 'source', 'selectionRef', 'where', 'keys', 'metric', 'direction', 'limit', 'missing', 'ties', 'limits'], 'rank plan');
  if (p.kind !== 'rank' || p.version !== 1) invalid('Rank requires kind rank and version 1');
  if (p.direction !== 'asc' && p.direction !== 'desc') invalid('Rank direction must be asc or desc');
  if (p.missing !== 'exclude' || p.ties !== 'keys-ascending') invalid('Rank requires explicit missing:exclude and ties:keys-ascending');
  if (!Array.isArray(p.keys) || p.keys.length < 1 || p.keys.length > 4 || new Set(p.keys).size !== p.keys.length) invalid('Rank requires 1 to 4 distinct complete key fields');
  for (const key of p.keys) textId(key, 'rank key');
  textId(p.metric, 'rank metric'); positiveLimit(p.limit, 'rank limit', 100);
  if (p.keys.includes(p.metric)) invalid('Rank metric cannot also be an identity key');
  const limits: Record<keyof RankLimits, number> = { ...RANK_DEFAULT_LIMITS };
  if (p.limits !== undefined) {
    const overrides = record(p.limits, Object.keys(limits), 'rank limits');
    for (const key of Object.keys(overrides) as (keyof RankLimits)[]) {
      positiveLimit(overrides[key], key, MAX[key]); limits[key] = overrides[key] as number;
    }
  }
  // The existing expression/plan validator owns source IDs, ops and the predicate tree.
  const common = normalizePlan({ kind: 'profile', version: 1, ops: p.ops as number, source: p.source as RankPlan['source'], selectionRef: p.selectionRef as string,
    ...(p.where === undefined ? {} : { where: p.where as RankPlan['where'] }), fields: [{ field: p.metric, statistics: ['max'] }] });
  return declaration({ kind: 'rank', version: 1, ops: common.ops, source: common.source, selectionRef: common.selectionRef,
    ...(common.where === undefined ? {} : { where: common.where }), keys: p.keys as string[], metric: p.metric, direction: p.direction,
    limit: p.limit, missing: 'exclude', ties: 'keys-ascending', limits });
}
