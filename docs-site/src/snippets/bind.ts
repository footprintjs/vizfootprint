// show
import {
  bindChartContext,
  createDashboardContext,
} from 'vizfootprint-ui/binding';

const context = createDashboardContext({ includeHover: false });
const chart = bindChartContext(context, { viewId: 'orders' });

// Say this each time your chart has finished drawing.
chart.commit({
  kind: 'bar',
  title: 'Orders by region',
  channels: {
    x: { field: 'region' },
    y: { field: 'orders', domain: [0, 50] },
  },
  marks: 4,
  omitted: 0,
});

// Send this with the next question.
export const packet = context.forTurn();
// end
export const read = () => context.read();
