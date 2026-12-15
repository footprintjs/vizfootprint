# One workspace, independent dashboards

Open **Orders**, select East, then open **Returns** and select West.
Switch back or choose **Split view**. Each chart keeps its own selection,
even though both use the same chart ID.

[Pin two charts](evidence/README.md#pin-a-comparison) with `PinnedComparison`
to show just the relevant evidence side by side and save it to a Story.

## Load on first use

This React example uses local counts and handles single-bar picks. The
workspace and the chart load when the page first renders `Sales`.

```tsx
import { lazy, Suspense, useState } from 'react';
import type { BarDatum } from 'vizfootprint-ui/bar';
import type { WorkspaceSplit } from 'vizfootprint-studio/workspace';
import 'vizfootprint-ui/styles.css';

const Bar = lazy(() => import('vizfootprint-ui/bar'));
const Boards = lazy(async () => {
  const { DashboardWorkspace } = await import('vizfootprint-studio/workspace');
  return { default: DashboardWorkspace<readonly BarDatum[]> };
});

function Regions({ data }: { data: readonly BarDatum[] }) {
  const [region, pick] = useState<string | null>(null);
  return <Bar viewId="regions" field="region" data={data} selected={region}
    onEmit={({ rawValue }) => {
      if (rawValue === null || typeof rawValue === 'string') pick(rawValue);
    }} />;
}

export function Sales() {
  const [active, activate] = useState('orders');
  const [split, resize] = useState<WorkspaceSplit | null>(null);
  return <Suspense fallback={<p>Opening dashboards…</p>}>
    <Boards scope="public-sample" style={{ height: 480 }}
      sheets={[{ id: 'orders', label: 'Orders' }, { id: 'returns', label: 'Returns' }]}
      activeId={active} onActivate={activate} split={split} onSplitChange={resize}
      openSheet={async ({ id }) => ({
        value: [
          { category: 'East', count: id === 'orders' ? 40 : 2 },
          { category: 'West', count: id === 'orders' ? 30 : 5 },
        ],
        dispose() {},
      })}
      renderDashboard={data => <Regions data={data} />} />
  </Suspense>;
}
```

## Keep the right state

- Give each authorized sheet a unique, stable ID. Renaming or reordering
  tabs preserves mounted dashboards. Removing a sheet closes it.
- Control the split with `split` and `onSplitChange`. Save the two IDs and
  left pane percentage to restore the layout. Omit both props for local
  layout state. Drag the divider or focus it and use the arrow keys.
  Narrow workspaces show only the active tab.
- Set `scope` to a nonsecret ID that changes with the viewer, dataset or
  access grant. Changing it retires all open dashboards. The host must
  authorize each read and write, including restoration.
- For a [full desk](../../README.md), construct an independent dashboard,
  session and stores in each `openSheet`. Use its `namespace` for saved
  state and pass its `signal` to pending reads. Pause hidden subscriptions
  in `visibility(visible, active)` and release resources in `dispose()`.

[Bind the assistant to the active sheet](assistant/README.md) to retire
pending actions when switching tabs. [Present saved evidence](evidence/README.md)
to compare figures from different sheets without moving either timeline.
