// Each target is specified independently of the renderer callback, so a
// plausible label or a ring in the right chart cannot satisfy the check.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { VizBoxPlot, VizHeatmap, VizHistogram, VizLine, VizMap, VizNetwork, VizScatter, VizTable } from 'vizfootprint-ui';
import { createVizScreenTools } from 'vizfootprint-ui/pointer';
import { frames } from './frames.jsx';

window.verifyFrames = frames;

const geo = {
  type: 'FeatureCollection',
  features: [{
    type: 'Feature', properties: { name: 'North' },
    // Concave. The geometric centre of its bounding box is empty.
    geometry: { type: 'Polygon', coordinates: [[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4],[0,0]]] },
  }],
};
const cases = [
  [VizMap, { geo, regionField: 'site', data: [{ region: 'North', value: 12 }] },
    'North', 12, '[data-region="North"]'],
  [VizHeatmap, { data: [{ x0: 1, x1: 2, y: 'Desk', count: 6 }, { x0: 0, x1: 1, y: 'Phone', count: 0 }] },
    '1–2 × Desk', 6, '[data-cell="1|Desk"]'],
  [VizHistogram, { field: 'price', data: [{ x0: 1, x1: 2, count: 0 }, { x0: 0, x1: 1, count: 7 }] },
    '0–1', 7, '[data-bucket="0"]'],
  [VizBoxPlot, { data: [{ category: 'A', count: 10, q1: 1, median: 2, q3: 3, whiskerLo: 0, whiskerHi: 4, outliers: [6] }] },
    'A', 10, '[data-box="A"]'],
  [VizNetwork, { keyField: 'id', showNodeLabels: true, nodes: [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', x: 2, y: 2 }],
    edges: [{ source: 'a', target: 'a', sx: 0, sy: 0, tx: 0, ty: 0 }] },
    'A', 2, '[data-node="a"]'],
  [VizLine, { dots: 'ends', data: [{ at: 1, value: 2, series: 'West' }, { at: 1, value: 6, series: 'West' },
    { at: 2, value: 8, series: 'West' }, { at: 3, value: 10, series: 'West' }] },
    '1 · West', 4, '.vzf-line-dot'],
  [VizScatter, { labelField: 'city', data: [{ id: 'private-1', x: 1, y: 7, category: 'red', row: { city: 'Stockholm' } },
    { id: 'private-2', x: 3, y: 4, category: 'blue' }] },
    'Stockholm · red · x 1 · y 7', 7, '.vzf-scatter .vzf-dot'],
  [VizTable, { columns: ['count', 'name'], screenColumns: { label: 'name', measure: 'count' },
    data: [{ id: 'private-r1', name: 'South', count: 2 }, { id: 'private-r2', name: 'North', count: 8 }] },
    'South', 2, 'tbody td'],
];

window.verify = async () => {
  const host = document.querySelector('main');
  const results = [];
  for (const [Chart, props, label, measure, selector] of cases) {
    const root = createRoot(host);
    const charts = [{ viewId: 'private-id', field: 'private-field', title: 'Series', unit: 'units' }];
    const tools = createVizScreenTools({ charts, revision: () => 'private-viewer' });
    let emitted = 0;
    const width = Math.min(window.innerWidth - 32, 640);
    flushSync(() => root.render(<Chart {...props} width={width} height={300} screen={tools.marks('private-id')} onEmit={() => emitted++} />));
    const answer = await tools.call('chart_context');
    const mark = answer.marks?.find(row => row.label === label && row.measure === measure);
    const target = host.querySelector(selector);
    const point = () => tools.call('point_at_mark', { snapshot: answer.snapshot, mark: mark.mark });
    const state = mark ? await point() : answer;
    const ring = document.querySelector('.vzf-pointer-highlight:not([hidden])')?.getBoundingClientRect();
    const hit = ring && document.elementFromPoint(ring.left + ring.width / 2, ring.top + ring.height / 2);
    const evidence = {
      selector, label, measure, shown: state.display, exactHit: Boolean(hit && target === hit),
      emitted, leaked: JSON.stringify(answer).includes('private-'),
      ...(state.display !== 'shown' && { state, hit: hit?.localName }),
    };
    // The tool must stop reporting a landing when another element covers this mark.
    const cover = document.createElement('aside');
    cover.style.cssText = 'position:fixed;inset:0;background:white;z-index:100';
    document.body.append(cover);
    if (mark) evidence.covered = (await point()).reason;
    cover.remove();
    results.push(evidence);
    tools.dispose();
    root.unmount();
  }
  return results;
};
