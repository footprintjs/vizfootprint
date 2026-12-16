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
  // A pick in `flown` dims rows in `share` instead of dropping them.
  links: [
    {
      source: 'flown',
      kind: 'point',
      target: 'share',
      response: 'highlight',
    },
  ],
}).createSession();
// end
