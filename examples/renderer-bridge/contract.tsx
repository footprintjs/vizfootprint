// Compile against the consumer's actual renderer types.
import { createVizScreenTools, attachVisx, attachHighcharts } from 'vizfootprint-ui/pointer';
import Highcharts from 'highcharts';
import { Bar } from '@visx/shape';

const tools = createVizScreenTools({
  charts: [{ viewId: 'x', field: 'x', title: 'Items', unit: 'count' }],
  revision: () => 'current',
});
const chart = Highcharts.chart('root', {
  xAxis: { categories: ['East'] },
  series: [{ type: 'column', data: [1] }],
});
const stop = attachHighcharts(tools.marks('x'), chart, Highcharts.addEvent);
stop();
const refs = attachVisx(tools.marks('x'));
const view = <svg ref={refs.root}>
  <Bar innerRef={refs.bar({ key: 'a', label: 'East', measure: 1 })} />
</svg>;
