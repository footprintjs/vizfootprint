// Exercise an actual assistant turn, including the parent description. Only the
// two lines and grouped chart supply marks. The second dots coincide exactly.
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createDashboardContext, DashboardContextProvider, VizBar, VizFrame, VizLine } from 'vizfootprint-ui';
import { createVizDashboardAssistant } from 'vizfootprint-ui/pointer';

export async function frames() {
  const host = document.querySelector('main');
  const root = createRoot(host);
  const dashboard = createDashboardContext();
  const width = Math.min(innerWidth - 32, 640);
  const charts = ['Base', 'Top', 'Groups'].map((title, i) => ({
    viewId: 'private-' + title, field: i === 2 ? 'region' : 'hour', title, unit: 'orders',
  }));
  let grant = 'private-viewer';
  const revision = () => grant;
  const frames = ['stack'];
  const assistant = createVizDashboardAssistant(dashboard, { charts, frames, revision });
  let emitted = 0;
  const onEmit = () => emitted++;
  const layers = charts.slice(0, 2).map(({ viewId, title }, i) => ({
    kind: 'line', layerId: title,
    render: layout => <VizLine {...layout} viewId={viewId} screen={assistant.marks(viewId)}
      data={[{ at: 1, value: i ? 8 : 2 }, { at: 2, value: 6 }]} onEmit={onEmit} />,
  }));
  function refused(options) {
    const denied = createVizDashboardAssistant(dashboard, { revision, ...options });
    try { denied.prepare(); return false; }
    catch (error) { return error.message === 'View unavailable'; }
    finally { denied.dispose(); }
  }
  try {
    flushSync(() => root.render(
      <DashboardContextProvider context={dashboard}>
        <VizFrame viewId="stack" layers={layers} width={width} height={250}
          domain={{ x: [0, 3], y: [0, 10] }} x={{ scale: 'quantitative', label: 'Hour' }}
          y={{ scale: 'quantitative', label: 'Orders' }} />
        <VizBar viewId="private-Groups" markScreen={assistant.marks('private-Groups')}
          width={width} height={250} field="region" groupField="year" selected="East" onEmit={onEmit}
          data={[{ category: 'East', group: '2024', count: 12 }, { category: 'East', group: '2025', count: 12 }]} />
      </DashboardContextProvider>
    ));
    const first = assistant.prepare();
    const context = await first.call('chart_context');
    const ring = () => document.querySelector('.vzf-pointer-highlight:not([hidden])');
    const locate = async (chart, label, measure, target) => {
      const mark = context.marks?.find(m => m.chart === chart && m.label === label && m.measure === measure);
      if (!mark) throw Error('Missing mark ' + JSON.stringify(context));
      const reply = await first.call('point_at_mark', { snapshot: context.snapshot, mark: mark.mark });
      const box = ring()?.getBoundingClientRect();
      if (!box) return reply.reason;
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return target && hit === target ? reply.display : 'wrong-target';
    };
    const dots = layer => host.querySelectorAll('[data-layer="' + layer + '"] .vzf-line-dot');
    const base = dots('Base'), top = dots('Top');
    const positions = el => JSON.stringify(el.getBoundingClientRect());
    const overlap = positions(base[1]) === positions(top[1]);
    const baseHit = await locate('c1', '1', 2, base[0]);
    const topHit = await locate('c2', '2', 6, top[1]);
    const hidden = await locate('c1', '2', 6, base[1]);
    const year = host.querySelector('.vzf-barrect[aria-label^="East, 2025:"]');
    const grouped = await locate('c3', 'East · 2025', 12, year);
    first.acknowledge();
    const second = assistant.prepare(true);
    const retired = !ring() && (await first.call('chart_context')).reason;
    const fresh = await second.call('chart_context');
    grant = null;
    const revoked = await second.call('point_at_mark', { snapshot: fresh.snapshot, mark: fresh.marks[0].mark });
    grant = 'new-viewer';
    return {
      kinds: first.packet.charts.map(c => c.kind).sort(),
      noParent: refused({ charts }), missingLayer: refused({ frames, charts: charts.slice(1) }),
      charts: context.charts.map(c => c.title), leaked: JSON.stringify(context).includes('private-'),
      overlap, baseHit, topHit, hidden, grouped, emitted, selected: fresh.marks.filter(m => m.outline === 'selected').length,
      packet: first.packet.kind, next: second.packet.kind, retired, revoked: !ring() && revoked.reason,
    };
  } finally {
    assistant.dispose();
    root.unmount();
  }
}
