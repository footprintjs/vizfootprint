// Compile against the consumer's actual renderer types.
import { createVizScreenTools, attachVisx, attachHighcharts } from 'vizfootprint-ui/pointer';
import Highcharts from 'highcharts';
import { Bar, Circle } from '@visx/shape';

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
const line = Highcharts.chart('line', {
  series: [{ type: 'line', marker: { enabled: true }, data: [[2.5, 8]] }],
});
attachHighcharts(tools.marks('x'), line, Highcharts.addEvent, { marks: 'points' })();
const refs = attachVisx(tools.marks('x'));
const view = <svg ref={refs.root}>
  <Bar innerRef={refs.bar({ key: 'a', label: 'East', measure: 1 })} />
  <Circle innerRef={refs.point({ key: 'b', label: '2.5', measure: 8 })} />
</svg>;
