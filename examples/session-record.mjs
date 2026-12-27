// @example Ask a saved session which steps an answer stands on, and walk it step by step, with Foottrace.
import assert from 'node:assert/strict';
import { formatSlice, keysReadFromMap, sliceForKey, sliceToJSON, stateAt } from 'foottrace';
import { correlation, formula } from 'vizfootprint/calculations';
import { buildDashboard } from 'vizfootprint/def';
import { serializeLog } from 'vizfootprint/log';
import { columnKey, sessionRecord } from 'vizfootprint/record';

const def = {
  data: { days: { key: 'id', rows: [
    { id: 'Mon', heat: 12, cups: 40, price: 3 },
    { id: 'Tue', heat: 15, cups: 38, price: 3 },
    { id: 'Wed', heat: 21, cups: 30, price: 3 },
    { id: 'Thu', heat: 27, cups: 18, price: 4 },
    { id: 'Fri', heat: 30, cups: 2, price: 4 },
  ] } },
  defaultTable: 'days',
  actors: { bars: { actor: 'user', label: 'Cups by day' }, dots: { actor: 'user', label: 'Cups by heat' } },
  encodings: [
    { viewId: 'bars', chartKind: 'bar', channels: ['x', 'y'], initial: { x: 'id', y: 'cups' } },
    { viewId: 'dots', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'heat', y: 'cups' } },
  ],
};
const session = buildDashboard(def, { analyses: [correlation, formula] }).createSession();
const cause = (intent) => ({ requestedBy: 'user', computedBy: 'user', intent });
const range = (viewId, field, ends, intent) => session.dispatch({ verb: 'filter', viewId, field, range: ends, cause: cause(intent) });

await range('dots', 'cups', [10, 90], 'leave the closed day out');
await session.declareAnalysis('earned', { def: { builtin: 'formula', table: 'days', name: 'earned', expression: 'cups * price' }, cause: cause('what did each day earn?') });
await range('bars', 'heat', [0, 20], 'only the cool days');
await range('bars', 'heat', null, 'all days again');
await session.declareAnalysis('link', { def: { builtin: 'correlation', x: 'heat', y: 'earned' }, cause: cause('do warm days earn less?') });

// A page saves these two: the definition and the log. Nothing is opened from here on.
const { record, reads, unknown, commitOf } = sessionRecord({ def, log: serializeLog(session.log.records) });

// Which steps does the answer stand on? Not on the cool days: that pick was gone again.
const back = sliceForKey(record.commitLog, 'analysis:link', keysReadFromMap(reads));
console.log(formatSlice(back));
assert.deepEqual(reads.get('analyze#5'), ['selection:dots', columnKey('days', 'earned')]);
assert.equal(unknown.size, 0); // and nothing is open about any step

// Who asked for each of them, and why, is on its commit.
const commits = new Map(session.log.records.map((commit) => [commit.id, commit]));
const words = Object.keys(sliceToJSON(back).nodes).map((step) => commits.get(commitOf.get(step)).cause.intent);
assert.deepEqual(words, ['do warm days earn less?', 'leave the closed day out', 'what did each day earn?']);

// What stood after the third step?
assert.deepEqual(stateAt(record, 2).state['selection:bars'].clause, { kind: 'interval', field: 'heat', value: [0, 20] });
