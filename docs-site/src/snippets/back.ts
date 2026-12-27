import { buildDashboard, type DashboardDef } from 'vizfootprint';
import { formula, groupBy } from 'vizfootprint/calculations';
import { rows } from './rows.ts';

const dashboard: DashboardDef = { data: { flights: { rows, key: 'id' } }, defaultTable: 'flights', actors: { flown: { actor: 'user', label: 'Number of flights' }, share: { actor: 'user', label: 'Share delayed' } } };
const session = buildDashboard(dashboard, { analyses: [formula, groupBy] }).createSession();
const asked = (intent: string) => ({ cause: { requestedBy: 'user', computedBy: 'user', intent } }) as const;
await session.dispatch({ verb: 'select', viewId: 'flown', field: 'airport', value: 'Phoenix', ...asked('start with Phoenix') });
await session.declareAnalysis('late', { def: { builtin: 'formula', table: 'flights', name: 'late', expression: 'delayed / flights' }, ...asked('how many are late?') });
await session.declareAnalysis('airlines', { def: { builtin: 'groupBy', by: 'airline', measure: 'late' }, ...asked('who is late less often?') });

// show
import { keysReadFromMap, sliceForKey, sliceToJSON } from 'foottrace';
import { sessionRecord } from 'vizfootprint/record';

// `dashboard` is the definition you gave to `buildDashboard`.
const { record, reads } = sessionRecord({
  def: dashboard,
  log: session.log.records,
});

// Back from the answer of the calculation `airlines`.
const back = sliceForKey(
  record.commitLog,
  'analysis:airlines',
  keysReadFromMap(reads),
);
export const steps = Object.values(sliceToJSON(back).nodes ?? {}).map(
  ({ stageName }) => stageName,
);
// ['who-is-late-less', 'start-with-phoenix', 'how-many-are-late']
// end
