import { buildDashboard } from 'vizfootprint';
import { rows } from './rows.ts';

// show
export const session = buildDashboard({
  data: { flights: { rows, key: 'id' } },
  defaultTable: 'flights',
  actors: {
    share: { actor: 'user', label: 'Share delayed' },
    flown: { actor: 'user', label: 'Number of flights' },
  },
}).createSession();
// end
