# Let an agent suggest dashboard charts

To preview the current result, start with [choosing a chart from a goal](intent/README.md).
For a persistent panel, use the approved recipe path below.

Load `vizfootprint/dashboard-charts` only for a host that offers chart suggestions.
A host registers the fields, units, aggregation and data source for each allowed
chart. The model chooses a goal and an optional recipe ID. Only the viewer can
accept a change. Existing charts, saved findings and filters stay intact.

“How do mean waits compare across desks?” asks for an answer. Use the
available measurements. Propose a new panel only when the viewer asks to
add a chart. They can describe the goal without naming a chart type.

| Request | Goal | Appearance |
| --- | --- | --- |
| Add a chart comparing mean waits by desk and shift | `compare` | Bars with one zero-based scale, optionally split by group |
| Add a chart showing where waits are concentrated | `distribution` | Histogram with shared edges and optional groups |
| Add a chart showing which measurements move together | `correlation` | Signed Pearson matrix with a sample size for each pair |

## Connect a host

```ts
import { dashboardChartTools, type DashboardChartHost } from 'vizfootprint/dashboard-charts';

function deskCharts(host: Pick<DashboardChartHost, 'current' | 'commit'>) {
  const wait = { field: 'minutes', label: 'Wait', unit: 'min' };
  return dashboardChartTools({
    names: 'api-safe',
    recipes: [
      { id: 'by-desk', title: 'Mean wait by desk', goal: 'compare',
        category: { field: 'desk' }, group: { field: 'shift' },
        measure: wait, aggregate: 'mean' },
      { id: 'spread', title: 'Wait times', goal: 'distribution',
        measure: wait, bins: 8, group: { field: 'shift' } },
      { id: 'pairs', title: 'Service measurements', goal: 'correlation',
        fields: [wait, { field: 'queueLength' }, { field: 'staff' }] },
    ],
    current: host.current,
    commit: host.commit,
  });
}
```

Give the model `port.instructions` and the current `port.tools` alongside your
other tools. The default names are `viz.add_chart` and `viz.remove_chart`.
The example uses `add_chart` and `remove_chart` for providers requiring simple
names. Recompute the menu on every change. It describes eligible recipes and
visible IDs without sending raw observations. The port never accepts raw rows,
calculated expressions, arbitrary rendering code or consent from a tool input.

The port checks the proposed arguments. It cannot infer intent from the
original question. If the request is ambiguous, ask before calling
`prepare`. A result of `awaiting-viewer` still requires explicit approval.
Report an addition only after an `applied` result and a fresh view of the panel.

```ts
const held = port.prepare(name, args);
if (held.status === 'refused') return held;
// The model can see held.result. The host alone has the two callbacks.
if (!await askViewer(held.result)) return held.decline();
return await held.approve();
```

A goal alone selects a chart when only one recipe fits. When several match,
provide a specific ID or ask the viewer. A removal requires the ID of a panel
on this shelf. Only six panels can be visible at a time. The registrar accepts
1–24 recipes. Selecting one leaves the original dashboard untouched.

## Authorization and history

- Create one port per authorized catalog. Only put model-visible fields and
  titles here. Make the old port's `current()` return `undefined` immediately
  when the viewer, grants or catalog changes.
- Return a non-reusable `revision`, the ordered `visible` panel IDs and
  `rowsFor(id)` from `current()`. Include a generation for every selection,
  path, seek, layout or data change, even when the cursor moves away and back.
  Prepare each complete, authorized slice before offering tools. Return
  `undefined` for a stale, truncated, partial or withheld slice.
- In `commit` compare the revision, current grants and prior visible IDs at
  the write itself. Return true only when the write succeeded. A thrown write
  reports an unknown outcome. Refresh before considering another request.
  Approval and decline consume the proposal before any asynchronous work.
- For a recorded Desk, pass the same native view to `useDashboardCharts`
  in `vizfootprint/studio/dashboard-charts`. A custom host can use
  `createDashboardChartHistory` from that entry. See the
  [authorization and replay example](../../skills/vizfootprint/examples/history.mjs).
  Seek to review an earlier order, or approve a new change to update the layout.
  A layout string never grants access. Recheck every data read on reopen.
- Render `port.panels()` with `DashboardChart` from the Studio entry.
  Discard old readings on every revision. A panel with `data: null` needs a
  visible unavailable state. Removal remains available for that panel.

## Calculation rules

Use complete slices of 1–100,000 rows. Missing measurements and numeric strings
are excluded and counted. Comparisons use nonnegative values with one observed
value per category/group or a declared sum or unweighted mean. The limit is
24 categories and eight groups. Histograms accept 1–32 equal-width bins. All
groups use identical edges. Only the last interval includes its upper bound.

The matrix uses 2–8 numeric fields and at least three finite same-row pairs
per cell. It reports missing pairs, constant fields and unsupported ranges.
A coefficient is descriptive. It cannot show cause, confirm an anomaly or
establish statistical significance. A host that wants to test a hypothesis
should use its declared analysis and evidence policy. The chart tools change
display state and make no inferential claim.

## Place approved charts in the dashboard

Use the optional [Studio integration](https://github.com/footprintjs/vizfootprint/blob/v11.1.0-beta.2/studio/src/dashboardCharts/README.md)
for a local approval control and measured Desk cells. A host with a persisted
layout can keep this port and append `dashboardChartCells(port.panels(), cell)`
to its fixed cells. Reproject after each filter, seek or permission change.

## Check a page result on the server

Keep the authorized recipes and visible IDs for the originating turn on the
server. Use the same namespace and name style as the registered port. Pass
decoded JSON as the receipt. A valid proposal still needs the viewer's choice
and a confirmed write. A valid refusal only carries public wording.

```ts
import { checkChartReceipt, CHART_REFUSALS, chartWhy } from 'vizfootprint/dashboard-charts';

const menu = { recipes, visible, names: 'api-safe' as const };
const call = { name: 'add_chart', args: { goal: 'compare', id: 'by-desk' } };
if (!checkChartReceipt(menu, call, receipt)) throw Error('Invalid chart preview');
if (receipt.status === 'refused' && receipt.reason === CHART_REFUSALS.refresh) refresh();
const explanation = chartWhy('compare');
```

The checker verifies the exact proposal fields or a refusal from the shared
vocabulary, including the Studio hook's refresh refusal. It never executes the
proposal. Check the turn, viewer, grants and revision independently. Discard
stale replies and keep the host's approval functions off the wire.

Comparison bars measure length from zero to a nonnegative peak. A negative
observation would extend past that scale. The entire proposal returns
`CHART_REFUSALS.signed` before approval, including when a group average would
be positive. The library never hides the negative rows or takes absolute values.

## CommonJS and Jest 29

The dashboard entry supports both ES imports and CommonJS. A CommonJS
server or a Jest 29 test can require the public subpath directly with
transforms off. The dedicated CommonJS build covers this entry only.

```js
const { checkChartReceipt, chartWhy, CHART_REFUSALS } = require('vizfootprint/dashboard-charts');
expect(chartWhy('compare')).toContain('Bars');
expect(CHART_REFUSALS.signed).toContain('nonnegative');
```
