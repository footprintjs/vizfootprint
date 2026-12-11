import { buildDashboard } from 'vizfootprint/def';
import { bindChartExport, emptySelection, exportView, readViewExport, scatterRenderer } from 'vizfootprint-ui';

export { readViewExport };

export async function mount() {
  const rows = [{ id: 'a', x: 1, y: 5 }, { id: 'b', x: 3, y: 12 }, { id: 'missing', x: 0, y: null }];
  const session = buildDashboard({ defaultTable: 'points', actors: { plot: { actor: 'user' } },
    data: { points: { source: { via: 'inline', format: 'rows', at: rows } } } }).createSession();
  await session.dispatch({ verb: 'select', viewId: 'plot', field: 'x', value: 1,
    cause: { requestedBy: 'user', computedBy: 'user', intent: 'select point' } });
  const overview = await session.overview();
  const element = document.querySelector('main')!;
  const bound = bindChartExport(scatterRenderer, element, { viewId: 'plot',
    callbacks: { emit() {}, hover() {}, reencodeRequest() {}, navigate() {} } });
  if (!bound.ok) throw new Error(bound.gap.detail);
  const { view } = bound;
  const state = { rows, encodings: { x: 'x', y: 'y' }, size: { width: 420, height: 240 },
    selection: emptySelection(), hover: ['a'], hoverPartly: ['a'], theme: {},
    frame: { y: { mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain: [0, 10], bounds: [0, 10] } } } as const;
  const paint = view.updateForExport({ state, provenance: { viewId: 'plot', revision: session.revision,
    overview, warnings: ['Limite 🟡 — données'] } });
  return { svg: (caption: boolean) => exportView(view, { format: 'svg', paint, caption }),
    png: (scale: number, caption: boolean) => exportView(view, { format: 'png', paint, scale, caption }),
    update: () => view.update(state), dispose: () => view.unmount(),
    warnings: [...element.querySelectorAll('.vzf-frame-warnings li')].map(li => li.textContent!), version: overview.sources.points!.version,
    commit: overview.time.cursor!, revision: session.revision };
}
