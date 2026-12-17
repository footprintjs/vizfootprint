import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';

const Bars = lazy(() => import('vizfootprint/ui/bar'));
const dashboard = createDashboardContext();
const root = createRoot(document.querySelector('main'));
const data = [{ category: 'A', count: 4 }, { category: 'B', count: 6 }];
const chart = { data, field: 'group', width: 420, height: 230 };

function show(Other, label) {
  flushSync(() => root.render(
    <DashboardContextProvider context={dashboard}>
      <Suspense fallback="Loading">
        <Bars {...chart} viewId="left" />
      </Suspense>
      {Other && <Other {...chart} viewId="right" ariaLabel={label} />}
    </DashboardContextProvider>
  ));
}

window.probe = {
  names: () => dashboard.read().charts.map(chart => chart.viewId),
  first: () => show(),
  async pair() {
    const { VizBar } = await import('vizfootprint/ui');
    show(VizBar, 'Before');
    const previous = dashboard.read();
    show(VizBar, 'After');
    return dashboard.forTurn(previous).changed.map(change => change.chart.viewId);
  },
  close: () => root.unmount(),
};
