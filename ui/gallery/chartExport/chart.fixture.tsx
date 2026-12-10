import { buildDashboard } from 'vizfootprint/def';
import { bindChartExport, emptySelection, exportView, readViewExport, scatterRenderer } from 'vizfootprint-ui';

export { readViewExport };

export async function draw() {
  const rows = [{ id: 'one', x: 1, y: 5 }, { id: 'two', x: 3, y: 12 }];
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { source: { format: 'rows', via: 'inline', at: rows } } } }).createSession();
  const element = document.querySelector('main')!;
  const overview = await session.overview();
  const bound = bindChartExport(scatterRenderer, element, { viewId: 'plot',
    callbacks: { emit() {}, hover() {}, reencodeRequest() {}, navigate() {} } });
  if (!bound.ok) throw new Error(bound.gap.detail);
  try {
    const paint = bound.view.updateForExport({ provenance: { overview, viewId: 'plot', revision: session.revision },
      state: { rows, encodings: { x: 'x', y: 'y' }, size: { width: 420, height: 240 }, selection: emptySelection(),
        hover: null, theme: {}, frame: { y: { mode: 'shared', basis: 'table', guide: 'merged',
          scale: 'quantitative', domain: [0, 10], bounds: [0, 10] } } } });
    return { svg: exportView(bound.view, { format: 'svg', paint }), version: overview.sources.points!.version,
      warning: element.querySelector('.vzf-frame-warnings li')!.textContent };
  } finally { bound.view.unmount(); }
}
