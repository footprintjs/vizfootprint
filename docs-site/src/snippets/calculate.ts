import type { DashboardDef } from 'vizfootprint';
import { rows } from './rows.ts';

const dashboard: DashboardDef = { data: { flights: { rows, key: 'id' } }, defaultTable: 'flights', actors: { share: { actor: 'user', label: 'Share delayed' } } };

// show
import { buildDashboard } from 'vizfootprint';
import { formula } from 'vizfootprint/calculations';

export const session = buildDashboard(dashboard, {
  analyses: [formula],
}).createSession();

await session.declareAnalysis('late', {
  def: {
    builtin: 'formula',
    table: 'flights',
    name: 'late',
    expression: 'delayed / flights',
  },
  cause: {
    requestedBy: 'user',
    computedBy: 'user',
    intent: 'how many are late?',
  },
});
// end
