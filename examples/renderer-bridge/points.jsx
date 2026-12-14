// Two points have the same y. Each x owns a distinct drawn marker.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { scaleLinear } from '@visx/scale';
import { Circle, LinePath } from '@visx/shape';
import Highcharts from 'highcharts';
import { attachHighcharts, attachVisx, createVizScreenTools } from 'vizfootprint-ui/pointer';

const samples = [[1, 8], [2.5, 8], [5, 3]];

function highcharts(element, screen, type) {
  const chart = Highcharts.chart(element, {
    chart: { type, height: 240, animation: false, reflow: false },
    title: { text: 'Latency' }, accessibility: { enabled: false },
    tooltip: { enabled: false }, legend: { enabled: false },
    xAxis: { tickPositions: samples.map(([x]) => x) },
    yAxis: { title: { text: 'ms' } },
    series: [{ type, animation: false, marker: { enabled: true, radius: 6 }, data: samples }],
  });
  attachHighcharts(screen, chart, Highcharts.addEvent, { marks: 'points' });
  const series = chart.series[0];
  return {
    marker: () => series.points[1].graphic.element,
    // Disable point reuse for the replacement check.
    replace: () => series.setData(samples.map(pair => [...pair]), true, false, false),
    remove: () => chart.destroy(),
  };
}

function visx(element, screen, type) {
  const root = createRoot(element);
  const refs = attachVisx(screen);
  const sx = scaleLinear({ domain: [0, 6], range: [0, element.clientWidth] });
  const sy = scaleLinear({ domain: [0, 10], range: [200, 20] });
  const x = d => sx(d[0]);
  const y = d => sy(d[1]);
  let generation = 0;
  function draw() {
    flushSync(() => root.render(
      <svg ref={refs.root} width="100%" height={240} aria-label="Latency in ms">
        {type === 'line' && <LinePath data={samples} x={x} y={y} stroke="#6856c9" />}
        {samples.map(d => <g key={d[0]}>
          <Circle key={generation} cx={x(d)} cy={y(d)} r={6} fill="#6856c9"
            innerRef={refs.point({ key: 'sample-' + d[0], label: String(d[0]), measure: d[1] })} />
          <text x={x(d)} y={y(d) - 12} textAnchor="middle">{d[0]} · {d[1]} ms</text>
        </g>)}
      </svg>
    ));
  }
  draw();
  return {
    marker: () => element.querySelectorAll('circle')[1],
    replace() { generation++; draw(); },
    remove: () => root.unmount(),
  };
}

window.mountPoints = (renderer, type) => {
  let grant = 'viewer-1';
  const tools = createVizScreenTools({
    charts: [{ viewId: 'latency', field: 'seconds', title: 'Latency', unit: 'ms' }],
    revision: () => grant,
  });
  const mount = renderer === 'visx' ? visx : highcharts;
  const chart = mount(document.querySelector('main'), tools.marks('latency'), type);
  return {
    ...chart,
    read: () => tools.call('chart_context', {}),
    point: ({ snapshot, marks }) => tools.call('point_at_mark', { snapshot, mark: marks[1].mark }),
    access(next) { grant = next; tools.reset(); },
    dispose: () => tools.dispose(),
  };
};
