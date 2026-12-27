import { flowChart } from './engine/index.js';
import { defineAnalysis } from './making/index.js';
import type { TableOutput } from '../analysis/types.js';
import type { DefinedAnalysis } from './making/index.js';
import type { Row } from '../data/types.js';
import { rowFromEntries } from '../data/rowRecord.js';
import { rankData } from '../data/rank/run.js';
import type { RankResult } from '../data/rank/types.js';
import { createArrayProfileProvider } from '../data/profile/memory.js';
import { declaration } from '../data/profile/validate.js';
import { normalizeRankAnalysisOptions, type RankAnalysisOptions } from '../analysis/rankOptions.js';

export interface RankTableOutput extends TableOutput { readonly ranking: RankResult }

/** Existing analyze/table channel: a receipt, not a newly materialized native table or row-selection act. */
export function rankAnalysis(input: RankAnalysisOptions): DefinedAnalysis<readonly Row[], RankTableOutput> {
  const opts = normalizeRankAnalysisOptions(input);
  return defineAnalysis<readonly Row[], RankTableOutput>({
    id: opts.id ?? `rank:${opts.schema.table}:${opts.plan.metric}`, kind: 'transform', produces: 'table', requiresCompleteInput: true,
    inputs: opts.schema.columns.map(column => ({ column: column.name })),
    judgeTable(table, columns) {
      const problems: string[] = [];
      if (table !== opts.schema.table) problems.push(`Rank schema names table ${opts.schema.table}, not ${table}`);
      // Empty/all-unknown memory tables cannot infer a type. The complete scan still validates every observed cell against the declared schema.
      for (const field of columns.length === 0 ? [] : opts.schema.columns) {
        const actual = columns.find(column => column.name === field.name);
        if (!actual) problems.push(`Rank input table has no column ${field.name}`);
        else if (actual.type !== 'unknown' && actual.type !== field.type) problems.push(`Rank schema type disagrees for ${field.name}`);

      }
      return problems;
    },
    build: () => flowChart('rank the complete analysis input', async scope => {
      const args = scope.$getArgs<{ rows: readonly Row[] }>();
      const ranked = await rankData(createArrayProfileProvider(opts.schema, args.rows), opts.plan, { operationId: opts.operationId, resultRef: opts.resultRef });
      // The native session already selected this input; scanned does not claim the original estate was read again.
      const ranking: RankResult = declaration({ ...ranked, conventions: { ...ranked.conventions, population: 'analysis-input' } });
      scope.$setValue('ranking', ranking);
    }, 'rank').build(),
    toRunInput: rows => ({ rows }),
    readOutput: ({ snapshot }) => {
      const ranking = snapshot.sharedState.ranking as RankResult;
      const schema: TableOutput['schema'] = rowFromEntries([...opts.plan.keys, opts.plan.metric].map(name => {
        const type = opts.schema.columns.find(column => column.name === name)!.type;
        return [name, type === 'number' ? 'float' : type] as const;
      }));
      return { ok: true, output: { as: 'table', name: opts.name ?? `ranked_${opts.schema.table}`, schema,
        rows: ranking.rows.map(row => rowFromEntries([...Object.entries(row.sourceRef.keys), [opts.plan.metric, row.value]])), ranking } };
    },
  });
}
