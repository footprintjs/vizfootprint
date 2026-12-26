import { buildDashboard, type DashboardDef } from 'vizfootprint';
import { rows } from './rows.ts';

const dashboard: DashboardDef = { data: { flights: { rows, key: 'id' } }, defaultTable: 'flights', actors: { share: { actor: 'user', label: 'Share delayed' } } };

// show
import { flowChart } from 'footprintjs';
import { analysisRecord, type CalculationKind, type CalculationRecord } from 'vizfootprint/def';
import { defineAnalysis } from 'vizfootprint/calculations';

interface ShareOfAll extends CalculationRecord {
  column: string;
  name: string;
  table: string;
}

/** Each number as a part of the sum of its column. */
const shareOfAll: CalculationKind<ShareOfAll> = {
  builtin: 'shareOfAll',
  // What a record of it says.
  lands: 'columns',
  takes: {
    required: { column: 'string', name: 'string', table: 'string' },
    optional: {},
  },
  reads: ({ column }) => ({ own: [column] }),
  names: ({ name }) => ({ columns: [name], all: true }),
  // How it is made: a flowchart.
  make: ({ id, column, name, table }) =>
    defineAnalysis<readonly Record<string, unknown>[]>({
      id: id ?? name,
      kind: 'transform',
      produces: 'columns',
      inputs: [{ column }],
      toRunInput: (rows) => ({ numbers: rows.map((row) => Number(row[column])) }),
      build: () =>
        flowChart('Add up the column', (scope) => {
          const { numbers } = scope.$getArgs<{ numbers: number[] }>();
          scope.$setValue('sum', numbers.reduce((sum, one) => sum + one, 0));
        }, 'sum')
          .addFunction('Divide each number by the sum', (scope) => {
            const { numbers } = scope.$getArgs<{ numbers: number[] }>();
            const sum = scope.$getValue('sum') as number;
            scope.$setValue(name, numbers.map((one) => one / sum));
          }, 'share')
          .build(),
      readOutput: () => ({
        ok: true,
        output: { as: 'columns', table, columns: { [name]: { type: 'float' } } },
      }),
    }),
};

const session = buildDashboard(dashboard, {
  analyses: [shareOfAll],
}).createSession();

export const { commit, gap } = await session.declareAnalysis('part', {
  def: analysisRecord(shareOfAll, {
    table: 'flights',
    column: 'flights',
    name: 'part',
  }),
  cause: { requestedBy: 'user', computedBy: 'user', intent: 'who flies most?' },
});
// end
export const why = session.why({ kind: 'column', column: 'part' });
export const read = await session.viewQuery({ columns: ['flights', 'part'] });
