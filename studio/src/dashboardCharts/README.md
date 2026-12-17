# Dashboard charts

Load the read-only chart panel separately from the dashboard editor and the reporting tools.

```tsx
import { buildChart, type ChartRecipe } from 'vizfootprint/dashboard-charts';
import { DashboardChart } from 'vizfootprint/studio/dashboard-charts';

const recipe: ChartRecipe = {
  id: 'service-wait',
  title: 'Waiting time across service desks',
  goal: 'compare',
  category: { field: 'desk', label: 'Desk' },
  measure: { field: 'minutes', label: 'Wait', unit: 'min' },
  aggregate: 'mean',
};
const data = buildChart(recipe, [
  { desk: 'A', minutes: 3 },
  { desk: 'A', minutes: 5 },
  { desk: 'B', minutes: 8 },
]);

export function WaitPanel() {
  return <DashboardChart recipe={recipe} data={data} />;
}
```

Use a complete authorized slice for each reading. The host owns the viewer's
approval, chart layout, and access to the current revision. On a change of
viewer, access, data, or selection, retire stale readings before rendering
their replacements. The panel checks that the id, title, goal, fields, units,
and options match the recipe. That check cannot detect stale data for an
unchanged recipe. Pass the result of `buildChart` directly. Handle a rejected
measurement in the host and show its reason.

- **Comparisons** show the observed value, mean, or sum and the number of
  contributing rows. One scale starts at zero across all categories and groups.
  Labels use up to three decimal places or three significant figures below one.
- **Distributions** use the same edges and vertical scale for each group.
  Open **Bin counts** for exact interval boundaries and counts. Every interval
  includes its lower edge. Only the final one includes its upper edge.
- **Correlations** show signed Pearson coefficients, rounded to three significant
  figures with ≈ when needed. The table lists the observation count and omissions
  for each field pair. Insufficient observations, a constant field, or an
  unsupported numeric range produce an explanation. A wide table can be scrolled
  horizontally by touch or keyboard while the row headings remain visible.

The ≈ sign marks rounded values. Exact bar values and coefficients appear
in the title of each measurement. When rounding would hide a difference,
the panel shows the exact values directly. Histogram edges always stay exact.

The panel never changes selections. It uses native HTML tables with text for
each measurement and inherits the existing `--vzf-*` theme with light defaults.
No global style import is necessary. A figure exposes `data-vzf="dashboard-chart"`,
`data-chart-id`, and `data-goal` for host styling and tests.

The panel and plot assign the same colour to each group even when the
table lists rows in a different order. Both layouts accept `colorOf`,
which receives a group name for grouped bars and distributions or a
category name for an ungrouped bar. Plain bins use the theme brand.

## Let an assistant propose a chart in your existing grid

Import `useDashboardCharts` from `vizfootprint/studio/dashboard-charts` in the
component that owns the Desk and chat. Use a fresh instance per viewer and
conversation. The comparison above can share the Desk's existing selection
handler, mark colours and dimensions.

```tsx
const extra = useDashboardCharts({
  view: deskView, // The same SessionView as the dashboard and time bar.
  recipes: [recipe],
  current: () => {
    const view = readAuthorizedView();
    if (!view) return undefined;
    return { revision: view.revision, rowsFor: () => view.rows };
  },
  cell: () => ({ onEmit: selectDesk, selection: deskSelection }),
});

const charts = desk => [...fixedCharts(desk), ...extra.cells];
// Supply charts to Desk. Render {extra.approval} beside the chat.
```

Each recipe id must be distinct from fixed chart ids. Return the complete
authorized rows for that recipe on the current filter. Advance the revision
on a permission, data, filter, binding or history change. Rerender the owner
when the view changes. If a recipe disappears or its definition changes,
its prior approval expires. An empty catalog disables both tools.

For each request, capture `extra.tools`, `extra.instructions` and `extra.propose`
together. Pass the first two to your agent. Route only a call offered in that
menu to `propose(call.name, call.args)` on the host. A result with status
`awaiting-viewer` asks for a decision. Stop there. Only a viewer click on
**Add chart** or **Remove chart** changes the local grid. Read the next
render before claiming a change. Dismiss and Keep leave the grid as it was.

A comparison uses the native bar chart, a distribution uses a histogram and
a correlation uses the signed coefficient table. The Desk measures each
cell. Use `cell(recipe)` to map its own selection, optional palette,
`markScreen` and `clauseId` to the correct address. Share an existing clause
only for the same field. For a custom grid, render `DashboardChart` with
`layout="plot"`, `width` and `height` inside an existing card.

## Record a change on the time bar

Use the same refreshed native view for the Desk and the hook. Create it with
`createSessionView(sessionSource(session), { as: 'user' })` from `vizfootprint/ui`.
Keep automatic refresh on. Approval writes one layout step for up to six optional
charts. A selection or saved note makes its own step. Proposals, refusals, hovering
and replaying do not append steps. An empty rail has no numbered position.
Choose `view: 'local'` only for a temporary grid without history.

The layout stores ordered names derived from validated recipes. Keep a matching,
authorized catalog when reopening. If a definition is missing or replaced, show
the unavailable state. Never borrow the data for a new recipe with the same id.

For a custom approval flow or rows supplied in the Desk projection, use
`createDashboardChartHistory(deskView, recipes)` from this entry with
`dashboardChartTools` from `vizfootprint/dashboard-charts`. The host checks
the current grants, source and revision at write time before calling
`history.commit(change)`. Read `history.visible()` for the ordered ids at
the cursor and append `dashboardChartCells(port.panels(), cell)` in the grid.
Treat `undefined` as unavailable. If acknowledgement is lost, refresh before
requesting any further change.

Enable `recordNoteCitations` when creating the session. Persist an ordered
checkpoint with its trusted identity and digest. Verify each restored note
reference with `readNoteCitation` before using `history.visibleAt(hit.commitId)`
to inspect the optional charts at that point on the active branch. The lookup
returns ids only. Check the authorized snapshot, table and row keys separately.
Seeking shows a previous layout. To change today's layout, approve a new change.

Find the runnable host and replay example in the core package under
`skills/vizfootprint/examples/history.mjs`. See the [report reader](../report/README.md)
for slides and scrolling findings.

## Follow the viewer's decision

```tsx
import { DashboardChartApproval, useDashboardCharts } from 'vizfootprint/studio/dashboard-charts';

const extra = useDashboardCharts({
  ...options,
  onDecision({ id, action, status }) {
    showDecision(id, action, status);
    if (status === 'unknown') refreshBoard();
  },
});

return <aside>{extra.approval}</aside>;
```

`awaiting-viewer` means approval is pending. `declined` leaves the dashboard
unchanged. `expired` means the preview lost its binding or the write was refused.
Only `applied` confirms the change. A missing acknowledgement gives `unknown`,
even if another revision arrived while the write was in flight. Check the new
layout before trying again. Keep the component keyed by viewer and conversation.

The default control uses the dashboard's surface, ink and line tokens.
Outside the desk's themed subtree the control has light defaults. For dark
mode or a custom palette, wrap the dashboard and the approval area in the
same `VizTheme` from `vizfootprint/ui`, or give both areas matching tokens.
`extra.pending` is stable until the proposal changes. When present, pass it to
`<DashboardChartApproval pending={extra.pending} />` in a separate host region
or draw your own buttons over `pending.result`, `pending.approve()` and
`pending.decline()`. Render a single approval control. Send only the data
returned by `propose` to the model. The Desk uses the recipe title as the
spoken label and keeps the recipe ID for selection, layout and replay.
