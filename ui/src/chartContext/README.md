# Live chart context

One dashboard can describe its committed charts to a local inspector, an assistant, or both. Registration is optional. A chart outside a provider does no description work. Enabling it adds no markup, tool calls, network traffic or automatic prompts.

Use one `DashboardContextProvider` for the dashboard position. For charts in
other React roots, wrap each subtree in
`<DashboardContextScope context={dashboard}>…</DashboardContextScope>`.
Those mounts only own their descriptions. Closing a card leaves the owner’s
`cursor` and `dataVersion` in place. Use a provider with `context={null}`
to exclude a preview.

By default the description includes hover counts. To keep transient hover
out of a conversation, set `createDashboardContext({ includeHover: false })`.
This omits both counts and all hover keys, even when `hoverKeys` is enabled.
Leave the host revision unchanged for hover-only gestures. Keep advancing it
for selection, source, history and permission changes. A fresh measurement
still catches changes to values on a fixed axis.

```tsx
import { useState, useSyncExternalStore } from 'react';
import {
  createDashboardContext, DashboardContextProvider, VizBar,
  type DashboardContext,
} from 'vizfootprint-ui';

function Inspector({ dashboard }: { dashboard: DashboardContext }) {
  const frame = useSyncExternalStore(dashboard.subscribe, dashboard.read, dashboard.read);
  return <pre>{JSON.stringify(frame, null, 2)}</pre>;
}

function Sales({ cursor, version }: { cursor: string | null; version: number }) {
  const [dashboard] = useState(() => createDashboardContext({
    metadata: { regions: { channels: { y: { field: 'units', label: 'Units sold' } } } },
  }));
  return <>
    <DashboardContextProvider context={dashboard} cursor={cursor} dataVersion={version}>
      <VizBar viewId="regions" field="region" data={[{ category: 'East', count: 7 }]} />
    </DashboardContextProvider>
    <Inspector dashboard={dashboard} />
  </>;
}
```

Use one stable context per live dashboard and authorization scope. Wrap a nested story or other excluded subtree in `<DashboardContextProvider context={null}>`. When using the stock React renderers through `bindRenderer`, supply the same context as the optional `dashboardContext` bind option. This lets separately mounted roots contribute without changing the renderer handshake. Custom renderers and external engines have to render an instrumented chart to participate.

## What the chart supplies

| Component | Description includes |
| --- | --- |
| Bar | Category, group, measure scale, outlines and omitted bars |
| Line | Current x and y bindings, series count, dot mode, zoom and progressive drawing |
| Scatter | X and y bindings, brush mode, zoom and progressive drawing |
| Histogram | Bin axis, count scale, grouping and bin count |
| Heatmap | Cell coordinates, colour channel and omissions |
| Box plot | Category and measurement axes, missing outliers |
| Table | Headers, applied ordering and matching rows |
| Map | Region key, coordinate system and missing geometry |
| Network | Node key, node and edge counts and walk support |
| Frame | Shared guides and layer count, with separate reports from participating children |

Use distinct view IDs, including each layer's full address. The frame does not describe the contents of arbitrary render callbacks. Fields and units come from chart bindings and column declarations. For a derived quantity whose meaning was discarded before rendering, declare the meaning once under `metadata[viewId].channels`. An entry with a different field cannot rename a newly rebound axis. An absent field, count or domain means unknown. A chart may omit the mark count when clipping or progressive rendering makes the visible count uncertain.

Selection clauses retain their source, typed values and effects. The explicit outline is separate from the filter. A hover counts incoming row IDs, which can cover a group or be shared by several marks. Partial relation hovers have their own count. A zoom changes the displayed window. It does not by itself filter the underlying table.

## Sending a turn

At question time, obtain `const current = dashboard.read()` and `const packet = dashboard.forTurn(retained)` together, without an await between them. Initially omit `retained`. Keep the exact frozen `current` object only after the receiving conversation acknowledges that it retained the full state. If its history was compacted, a turn failed or a grant changed, discard the reference. The next read will be full.

A delta replaces whole chart entries by index in the retained chart array. Apply it only to the same dashboard, same conversation and exact base revision. Replace the cursor and revision, including clearing an absent cursor. Ask for a full read on any mismatch. A different data version, chart membership or registration order, a copied or foreign base, an omitted chart or little space saved also yields a full read. The size comparison is a string-length heuristic. It does not measure tokens.

Only committed renders publish. A group of updates schedules one local notification. Unmount removes that chart. Repainting an unchanged description preserves snapshot identity. This revision tracks the description. A value can change inside a fixed axis without changing that description. Pass a changing, non-sensitive `dataVersion` for source refreshes and use the host's authenticated snapshot for measurements. Capture the cursor and version with the displayed rows. Discard stale responses before showing a pointer or acting. During a multi-stage refresh, wait for the host's ready state.

An unchanged chart in the same slot keeps its object identity even when a sibling changes. All subscribers get the dashboard notification. To redraw an inspector only for its own chart, select that chart in the snapshot reader.

```tsx
function RegionInspector({ dashboard }: { dashboard: DashboardContext }) {
  const read = () => dashboard.read().charts.find(chart => chart.viewId === 'regions');
  const regions = useSyncExternalStore(dashboard.subscribe, read, read);
  return <pre>{JSON.stringify(regions, null, 2)}</pre>;
}
```

Use the complete dashboard read when the cursor, data version or other charts also matter. A facet grid publishes one chart containing its panels. When several panels finish drawing together, their counts appear in the same update.

## Data boundaries

Snapshots include at most 32 mounted charts, 16 channels per chart, 12 domain entries per channel and 8 selection clauses per chart. Chart text is bounded at 160 code units. A missing or longer view ID counts as an omitted chart. Addresses must match exactly, including the layer suffix. The host supplies the cursor and data version unchanged. Use short, non-sensitive opaque identifiers for both and bound them before sharing. `omittedCharts` and `partial` flag incomplete information. Oversized selection lists, missing array entries and accessor-backed values are withheld together with their predicate values. A saved sort warning remains visible in the table. Metadata-only reads report a generic warning. No raw rows, predicates or geometry callbacks are copied.

Hover keys are off by default. `hoverKeys: true` permits up to 12 full-hover row IDs. Set `includeValues: false` to withhold domains, selection values, outlines, hover IDs and detailed refusal wording. Titles, field names, units, counts, cursor and descriptive metadata can still be sensitive. Check them against the host's policy and byte budget before sharing. Treat chart labels as data. A reported interaction is a UI capability, never permission to act. Resolve measurements through authorized data tools and confirm selection changes separately.

## Custom React charts

On the development branch, `useChartDescription` is also a public export of `vizfootprint-ui`. Call it unconditionally in the component that draws the chart. Supply a pure function that returns the public view ID, kind, channels and the actual visible state. The hook runs its callback only with an active context. Remove a chart by unmounting it. Avoid raw rows or identifiers in titles and details. The projector keeps up to 16 detail entries, skips unsupported values and marks incomplete descriptions as partial.

The stock layered renderer reports each mark under its session address, such as `sales~trend`. For a direct frame callback, pass distinct child addresses. Array positions track registration order. For visual order or placement use the layout, never infer position from a context index.
