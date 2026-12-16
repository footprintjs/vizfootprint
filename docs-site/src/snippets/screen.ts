// show
import { bindChartContext, createDashboardContext, setDashboardPosition } from 'vizfootprint-ui/binding';

const screen = createDashboardContext();
setDashboardPosition(screen, { dataVersion: 'week-12', cursor: 0 });
const chart = bindChartContext(screen, { viewId: 'orders' });

// Your chart says this each time it has finished drawing.
chart.commit({
  kind: 'bar',
  title: 'Orders by region',
  channels: { x: { field: 'region' }, y: { field: 'orders', domain: [0, 50] } },
  marks: 4,
  omitted: 0,
});

// This goes into the agent's next turn.
export const turn = screen.forTurn();
// end
