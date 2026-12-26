/** KINDS THAT A PAGE BRINGS, for the tests: one that lands a column, one that cuts a table, and one that reads a table beside its own. */
import { flowChart } from 'footprintjs';
import { defineAnalysis, type AnalysisModule, type AnalysisOutput, type OutputColumnType, type RelatedRows } from '../../../analysis/index.js';
import type { Row } from '../../../data/index.js';
import type { Measure } from '../../../derive/index.js';
import type { CalculationKind, CalculationRecord } from './index.js';

/** The answer of one plain function, as a calculation: what the chart computes is `values`, or the rows of a table. */
function computed(id: string, inputs: readonly string[], output: AnalysisOutput, values: (rows: readonly Row[], related: RelatedRows) => unknown, reads?: readonly string[]): AnalysisModule<readonly Row[], AnalysisOutput> {
  const key = output.as === 'columns' ? Object.keys(output.columns)[0]! : 'rows';
  return defineAnalysis<readonly Row[], AnalysisOutput>({
    id,
    kind: 'transform',
    produces: output.as,
    inputs: inputs.map((column) => ({ column })),
    ...(reads === undefined ? {} : { reads }),
    build: () => flowChart('compute', (scope) => scope.$setValue(key, scope.$getArgs<{ given: unknown }>().given), 'compute').build(),
    toRunInput: (rows, related) => ({ given: values(rows, related) }),
    readOutput: ({ snapshot }) => ({ ok: true, output: output.as === 'table' ? { ...output, rows: snapshot.sharedState[key] as Row[] } : output }),
  });
}

const column = (name: string, table: string, type: OutputColumnType = 'float'): AnalysisOutput => ({ as: 'columns', table, columns: { [name]: { type } } });

export interface MovingMean extends CalculationRecord {
  readonly column: string;
  readonly name: string;
  readonly window: number;
  readonly table?: string;
}

/** The mean of the last `window` values, as a column. */
export const movingMean: CalculationKind<MovingMean> = {
  builtin: 'movingMean',
  lands: 'columns',
  takes: { required: { column: 'string', name: 'string', window: 'whole' }, optional: { table: 'string' } },
  reads: ({ column: read }) => ({ own: [read] }),
  names: ({ name }) => ({ columns: [name], all: true }),
  madeOf: ({ column: read, window }, say) => ` from ${say.text(String(read))}, over ${String(window)} rows`,
  make: ({ id, column: read, name, window, table = 'data' }) =>
    computed(id ?? name, [read], column(name, table), (rows) => rows.map((_, at) => {
      const last = rows.slice(Math.max(0, at + 1 - window), at + 1).map((row) => Number(row[read]));
      return last.reduce((sum, value) => sum + value, 0) / last.length;
    })),
};

export interface PerGroup extends CalculationRecord {
  readonly by: string;
  readonly name: string;
  readonly table?: string;
}
const HOW_MANY: Measure = { as: 'how_many', expr: { op: 'count', args: [{ col: 'id' }] } };

/** How many rows there are of each group, as a table of its own. */
export const perGroup: CalculationKind<PerGroup> = {
  builtin: 'perGroup',
  lands: 'table',
  takes: { required: { by: 'string', name: 'string' }, optional: { table: 'string' } },
  reads: ({ by }) => ({ own: [by, 'id'] }),
  cuts: ({ by, name }) => ({ name, groupBy: [by], measures: [HOW_MANY] }),
  make: ({ id, by, name }) =>
    computed(id ?? name, [by, 'id'], { as: 'table', name, schema: { [by]: 'string', how_many: 'int' }, rows: [] }, (rows) =>
      [...new Set(rows.map((row) => row[by]))].map((group) => ({ [by]: group, how_many: rows.filter((row) => row[by] === group).length }))),
};

export interface Beside extends CalculationRecord {
  readonly from: string;
  readonly name: string;
}

/** The sum of the column `size` of another table, on every row of `stops`. Its columns are always for that table. */
export const besideSum: CalculationKind<Beside> = {
  builtin: 'besideSum',
  lands: 'columns',
  ownTable: 'stops',
  takes: { required: { from: 'string', name: 'string' }, optional: {} },
  reads: ({ from }) => ({ own: [], beside: { table: from, columns: ['size'] } }),
  names: ({ name }) => ({ columns: [name], all: true }),
  make: ({ id, from, name }) =>
    computed(id ?? name, [], column(name, 'stops'), (rows, related) => rows.map(() => related[from]!.reduce((sum, row) => sum + Number(row['size'] ?? 0) + Object.keys(row).length - 1, 0)), [from]),
};

export const BROUGHT: readonly CalculationKind[] = [movingMean, perGroup, besideSum];
