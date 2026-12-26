// @example Bring a kind of calculation of your own, name it as data like one of the library, and open the saved session again.
import assert from 'node:assert/strict';
import { flowChart } from 'footprintjs';
import { defineAnalysis } from 'vizfootprint/analysis';
import { buildDashboard, validateDashboardDef } from 'vizfootprint/def';
import { serializeLog } from 'vizfootprint/log';
import { commitWords } from 'vizfootprint/session';

/** The mean of a day and the days before it, as a new column. */
const runningMean = {
  builtin: 'runningMean',
  // What a record of it says, without running it.
  lands: 'columns',
  takes: { required: { column: 'string', name: 'string', days: 'whole' }, optional: { table: 'string' } },
  reads: ({ column }) => ({ own: [column] }),
  names: ({ name }) => ({ columns: [name], all: true }),
  madeOf: ({ column, days }, say) => `, the mean of ${say.text(column)} over ${days} days`,
  // How it is made.
  make: ({ id, column, name, days, table = 'data' }) => defineAnalysis({
    id,
    kind: 'transform',
    produces: 'columns',
    inputs: [{ column }],
    toRunInput: (rows) => ({ cells: rows.map((row) => row[column]) }),
    build: () => flowChart('Mean of the days so far', (scope) => {
      const { cells } = scope.$getArgs();
      scope[name] = cells.map((_, at) => {
        const last = cells.slice(Math.max(0, at + 1 - days), at + 1);
        return last.reduce((sum, cell) => sum + cell, 0) / last.length;
      });
    }, 'mean').build(),
    readOutput: () => ({ ok: true, output: { as: 'columns', table, columns: { [name]: { type: 'float' } } } }),
  }),
};
const analyses = [runningMean];

// The definition stays data: it names the calculation, and it can be stored and sent.
const def = JSON.parse(JSON.stringify({
  data: { days: { key: 'id', rows: [{ id: 'Mon', cups: 40 }, { id: 'Tue', cups: 38 }, { id: 'Wed', cups: 30 }, { id: 'Thu', cups: 18 }] } },
  defaultTable: 'days',
  actors: { line: { actor: 'user', label: 'Cups by day' } },
  analyses: { calm: { builtin: 'runningMean', table: 'days', column: 'cups', name: 'calm', days: 2 } },
}));

// Without the kind, a door says which names there are. With it, the record is judged like any other.
assert.match(validateDashboardDef(def)[0], /"runningMean" is not a builtin analysis/);
assert.deepEqual(validateDashboardDef(def, { analyses }), []);
assert.deepEqual(validateDashboardDef({ ...def, analyses: { calm: { ...def.analyses.calm, days: 0 } } }, { analyses }), [
  'analyses["calm"].days must be a whole number of at least 1 (the "runningMean" analysis needs it)',
]);

const open = () => buildDashboard(def, { analyses }).createSession();
const calmOf = async (session) => (await session.viewQuery({ columns: ['calm'] })).rows.map((row) => row.calm);

const session = open();
await session.declareAnalysis('calm', { cause: { requestedBy: 'user', computedBy: 'user', intent: 'without the jumps' } });
assert.deepEqual(await calmOf(session), [40, 39, 34, 24]);
console.log(commitWords(session.log.records[0], undefined, { analyses }));

// The log holds the record and none of the numbers. Another session of the same page computes them again.
const again = open();
assert.equal((await again.replay(serializeLog(session.log.records))).ok, true);
assert.deepEqual(await calmOf(again), [40, 39, 34, 24]);
