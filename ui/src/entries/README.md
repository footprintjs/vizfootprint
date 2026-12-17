# Load charts when needed

Use one installed copy of `vizfootprint`. The main entry and chart imports share the same chart registry, React providers and layer identities. Pass the same dashboard to the assistant. Each chart entry supports both a named import and a default component for React.lazy.

```tsx
import { lazy, Suspense, useState } from 'react';
import { createDashboardContext, DashboardContextProvider } from 'vizfootprint/ui/context';
import { ChartFrame } from 'vizfootprint/ui/frame';
import 'vizfootprint/ui/styles.css';

const Bars = lazy(() => import('vizfootprint/ui/bar'));

export function Results({ visible }: { visible: boolean }) {
  const [dashboard] = useState(() => createDashboardContext());
  return (
    <DashboardContextProvider context={dashboard}>
      {visible && <div className="vzf" style={{ display: 'flex', flexDirection: 'column', height: 240 }}>
        <ChartFrame>{({ width, height }) => (
          <Suspense fallback={<span>Loading results…</span>}>
            <Bars viewId="scores" field="group" width={width} height={height}
              data={[{ category: 'A', count: 4 }, { category: 'B', count: 6 }]} />
          </Suspense>
        )}</ChartFrame>
      </div>}
    </DashboardContextProvider>
  );
}
```

Under `vizfootprint/ui`, use `/candlestick`, `/bar`, `/line`, `/scatter`, `/map`, `/table`, `/histogram`, `/boxplot`, `/heatmap` or `/network` for a single chart. The `/frame` default is VizFrame for overlays. Its named ChartFrame measures its own flex box. Give its parent a height, a flex layout and the `.vzf` class as above. The `/facets` entry provides mountFacetGrid, which loads the stock renderer.

Use [ReferenceLine](../reference/README.md) from `/reference` for a fixed, mean or median guide. A guide can load independently of its chart.

A lazy chart joins [dashboard context](../chartContext/README.md) only after mounting. Handle the initial empty picture and read again after a commit. Unmounting a chart retires its description. Keep the whole installed dist directory together when serving modules directly. The ESM entries import shared files beside them. The single script build remains standalone.
