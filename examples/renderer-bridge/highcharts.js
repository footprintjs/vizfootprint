import Highcharts from 'highcharts';
import { attachHighcharts } from 'vizfootprint-ui/pointer';

export function mount(element, viewId, rows, tools) {
  const chart = Highcharts.chart(element, {
    chart: { type: 'column', width: element.clientWidth, height: 260, animation: false, reflow: false },
    title: { text: undefined }, legend: { enabled: false }, accessibility: { enabled: false },
    tooltip: { enabled: false },
    xAxis: { categories: rows.map(d => d.category), minRange: 1 },
    yAxis: { title: { text: null }, min: 0 },
    plotOptions: { series: { animation: false, states: {
      select: { color: '#6856c9', borderColor: '#13134b', borderWidth: 3 },
    } } },
    series: [{ type: 'column', color: '#6856c9', data: rows.map(d => d.count) }],
  });
  if (WITH_SCREEN) attachHighcharts(tools.marks(viewId), chart, Highcharts.addEvent);

  // Keyboard and click handling belong to this host. The adapter never selects.
  let selected;
  function buttons() {
    for (const point of chart.series[0].points) {
      const graphic = point.graphic.element;
      const toggle = () => {
        point.select();
        selected = point.selected ? point.category : undefined;
        chart.redraw(false);
      };
      graphic.setAttribute('role', 'button');
      graphic.setAttribute('tabindex', '0');
      graphic.setAttribute('aria-pressed', String(!!point.selected));
      graphic.setAttribute('aria-label', `Select ${point.category} (${point.y})`);
      graphic.onclick = toggle;
      graphic.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggle(); }
      };
    }
  }
  buttons();
  Highcharts.addEvent(chart, 'render', buttons);
  return {
    draw(next = rows) {
      if (next.length !== rows.length) chart.xAxis[0].setCategories(next.map(d => d.category), false);
      rows = next;
      chart.series[0].setData(rows.map(d => ({ y: d.count, selected: d.category === selected })), true, false);
    },
    resize() { chart.setSize(element.clientWidth, 260, false); },
    zoom() { chart.xAxis[0].setExtremes(1, 2); },
    pending() { chart.series[0].points[1].update(999, false); },
    remove: () => chart.destroy(),
  };
}
