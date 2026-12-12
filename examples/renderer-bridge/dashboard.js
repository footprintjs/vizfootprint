import { createVizScreenTools } from 'vizfootprint-ui/pointer';
import { mount } from 'example-renderer';

const charts = [
  { viewId: 'private-sales', field: 'category', title: 'Sales', unit: 'orders' },
  { viewId: 'private-returns', field: 'category', title: 'Returns', unit: 'orders' },
];
let revision = 1;
let shared = true;
const tools = WITH_SCREEN ? createVizScreenTools({
  charts, revision: () => shared ? 'private-viewer-' + revision : null, pages: true,
}) : undefined;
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
  // Deliberately hold the revision steady to exercise the independent picture check.
  data[0][0].count = data[0][0].count === 19 ? 20 : 19;
  views[0].draw();
}
function invalidate() {
  revision++;
  tools?.reset();
}
function resize() {
  invalidate();
  views.forEach(view => view.resize());
}
window.addEventListener('resize', resize);

if (WITH_SCREEN) {
  const read = (args = {}) => tools.call('chart_context', args);
  const point = (snapshot, mark) => tools.call('point_at_mark', { snapshot, mark });
  const status = document.querySelector('output');
  const access = document.querySelector('#access');
  document.querySelector('nav').hidden = false;
  let held;
  document.querySelector('#read').onclick = async () => {
    held = await read();
    if (!held.ok) { status.textContent = held.reason; return; }
    const returns = held.marks.filter(m => m.chart === 'c2');
    const largest = Math.max(...returns.map(m => m.measure));
    const winners = returns.filter(m => m.measure === largest);
    // Report every tie, then point only to the first leader in display order.
    held.target = winners[0].mark;
    status.textContent = winners.map(m => m.label).join(' and ') + ' had the most returns (' + largest + ').';
  };
  document.querySelector('#point').onclick = async () => {
    if (!held?.ok) { status.textContent = 'Read the charts first.'; return; }
    const answer = await point(held.snapshot, held.target);
    status.textContent = answer.ok ? 'Highlighted. Selection unchanged.' : answer.reason;
  };
  document.querySelector('#update').onclick = update;
  const filter = document.querySelector('#filter');
  const ties = document.querySelector('#ties');
  filter.onclick = ties.onclick = event => {
    const button = event.currentTarget;
    button.ariaPressed = String(button.ariaPressed !== 'true');
    invalidate();
    data[0][1].count = ties.ariaPressed === 'true' ? 12 : 34;
    data[1][2].count = ties.ariaPressed === 'true' ? 12 : 4;
    views.forEach((view, i) => view.draw(data[i].filter(row => filter.ariaPressed !== 'true' || row.category !== 'West')));
    status.textContent = 'Charts changed. Read again.';
  };
  access.onclick = () => {
    shared = !shared;
    invalidate();
    access.textContent = shared ? 'Revoke access' : 'Restore access';
    status.textContent = shared ? 'Access restored. Read again.' : 'Access revoked.';
  };
  window.demo = {
    read, point, update,
    pending: views[0].pending,
    zoom: views[0].zoom,
    remove() {
      window.removeEventListener('resize', resize);
      views.forEach(view => view.remove());
    },
    close() { tools.dispose(); },
  };
} else {
  window.demo = { update };
}
