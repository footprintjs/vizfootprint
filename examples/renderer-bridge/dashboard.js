import { createVizScreenTools } from 'vizfootprint-ui/pointer';
import { mount } from 'example-renderer';

// The same category appears in two charts. Only the address from the
// authorized screen read can distinguish the two marks with the same label.
const charts = [
  { viewId: 'private-sales', field: 'category', title: 'Sales', unit: 'orders' },
  { viewId: 'private-returns', field: 'category', title: 'Returns', unit: 'orders' },
];
let revision = 'private-viewer-1';
const tools = WITH_SCREEN ? createVizScreenTools({ charts, revision: () => revision, pages: true }) : undefined;
const data = [[19, 34, 23, 42], [7, 12, 4, 5]].map(values =>
  ['East', 'West', 'South', 'North'].map((category, i) => ({ category, count: values[i] })));
const views = charts.map(({ viewId, title }, index) => {
  const panel = document.createElement('section');
  panel.innerHTML = '<h2></h2><div></div>';
  panel.firstChild.textContent = title;
  document.querySelector('main').append(panel);
  return mount(panel.lastChild, viewId, data[index], tools);
});
function update() {
  data[0][0].count = data[0][0].count === 19 ? 20 : 19;
  views[0].draw();
}
if (WITH_SCREEN) {
  const read = (args = {}) => tools.call('chart_context', args);
  const point = (snapshot, mark) => tools.call('point_at_mark', { snapshot, mark });
  const status = document.querySelector('output');
  let held;
  document.querySelector('#read').onclick = async () => {
    held = await read();
    if (!held.ok) { status.textContent = held.reason; return; }
    const winner = held.marks.filter(m => m.chart === 'c2').reduce((a,b) => a.measure > b.measure ? a : b);
    held.target = winner.mark;
    status.textContent = winner.label + ' had the most returns (' + winner.measure + ').';
  };
  document.querySelector('#point').onclick = async () => {
    if (!held?.ok) { status.textContent = 'Read the charts first.'; return; }
    const answer = await point(held.snapshot, held.target);
    status.textContent = answer.ok ? 'Highlighted. Selection unchanged.' : answer.reason;
  };
  document.querySelector('#update').onclick = update;
  document.querySelector('#revoke').onclick = () => { revision = null; status.textContent = 'Access revoked.'; };
  window.demo = {
    read, point, update,
    revoke() { revision = null; },
    restore() { revision = 'private-viewer-2'; },
    pending: views[0].pending,
    zoom: views[0].zoom,
    remove() { views.forEach(view => view.remove()); },
    close() { tools.dispose(); },
  };
} else {
  window.demo = { update };
}
