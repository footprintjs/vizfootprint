import { normalizeRankAnalysisOptions, type RankAnalysisOptions } from '../../../analysis/rankOptions.js';
import type { KindFacts } from '../kind.js';
import type { RankDecl } from '../transforms.js';

/** The first rows by one measure, with what was left out and why. */
export const rank: KindFacts<RankDecl> = {
  builtin: 'rank',
  lands: 'table',
  takes: {
    required: { schema: 'node', plan: 'node', operationId: 'string', resultRef: 'string' },
    optional: { name: 'string', id: 'string' },
    judge: (decl, where, problems) => {
      try { normalizeRankAnalysisOptions(decl as unknown as RankAnalysisOptions); }
      catch (error) { problems.push(`${where}: ${(error as Error).message}`); } // every refusal on this path is an Error (`../../../data/profile/validate.ts` · `invalid`, `../../../calculations/rank.ts`)
    },
  },
  reads: ({ schema }) => ({ own: schema.columns.map(({ name }) => name) }),
};
