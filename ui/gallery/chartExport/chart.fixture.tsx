import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { buildDashboard } from 'vizfootprint/def';
import { VizScatter, exportView, readViewExport } from 'vizfootprint-ui';

export { readViewExport };

export async function draw() {
  const rows = [{ id: 'one', x: 1, y: 5 }, { id: 'two', x: 3, y: 12 }];
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { source: { format: 'rows', via: 'inline', at: rows } } } }).createSession();
  const element = document.querySelector('main')!;
  const overview = await session.overview();
  const root = createRoot(element);
  flushSync(() => root.render(<VizScatter data={rows} width={420} height={240} domain={{ y: [0, 10] }} />));
  const input = { element, overview, revision: session.revision, viewId: 'plot' };
  return { svg: exportView(input, { format: 'svg' }), version: overview.sources.points!.version,
    warning: element.querySelector('.vzf-outside-note')!.textContent };
}
