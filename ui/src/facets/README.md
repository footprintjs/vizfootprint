# Small multiples for a point view

Use `mountFacetGrid` from `vizfootprint-ui` for an opted-in single-table point or scatter view. Its cells use the stock point layer. A brush in any cell writes to the original view, so a linked view can include matching rows from multiple groups. Echo the same selection and hover state into the grid on each update.

Declare the grouping field with the view. The declaration seeds the existing facet encoding. Pass the current bindings on update so a re-encoding or replay uses the field at that cursor.

```ts
const view = {
  viewId: 'dots', chartKind: 'point', channels: ['x', 'y'],
  initial: { x: 'dose', y: 'response' },
  facet: { field: 'cohort', columns: 2 },
};
```

The default shares both numeric scales across the visible rows. Equal distances then represent equal changes in every cell. To compare shapes within each group, set either axis to independent, for example `scales: { y: 'independent' }` inside `facet`. If you declare a separate frame policy on x or y, it must fold the visible rows with `mode: 'shared', basis: 'rows'`. Each plotted row must carry two finite numbers and a usable discrete group value.

```ts
import { mountFacetGrid, type FacetSource } from 'vizfootprint-ui';

// The host owns this scope. Retire it whenever the grant, session, cursor or data version changes.
let permitted: FacetSource | undefined = {
  cursor: session.cursor(),
  version: null, // this example uses an inline, unversioned table
  viewQuery: query => session.viewQuery(query),
};
const grid = mountFacetGrid(element, {
  view, table: 'measurements', callbacks: dotsCallbacks, current: () => permitted,
});
await grid.update({ ...renderState, encodings: session.viewEncodings('dots') });
// On revocation, clear the host's scope and refresh before displaying the view again.
permitted = undefined;
await grid.update(renderState);
grid.unmount();
```

The grid normally names only groups observed in the permitted view. To retain an empty cell after filtering, the host can also supply `readUniverse(viewId, query)` on that same scope. Authorize the unfiltered membership read for that view separately. The query requests only the facet column of the named table. Forward the supplied query unchanged to the same native session used for the visible rows, and return its result. The session identifies the unfiltered membership read for that exact table and facet field. Both complete results must match the current cursor and table version. A filtered, crossed, edited, copied or unavailable membership result leaves the observed panels visible with a “membership is incomplete” status. A partial page clears the panels and reports incomplete input. Retiring the scope discards a late result.

Group panels use the existing group-value order and typed identities. Each caption names the group and its visible row count. `MAX_FACETS` is 16, the number of interactive charts in a four-by-four comparison. This limit admits panels. Each cell also needs enough height and width for the stock point layer to draw its marks. The default column count is the square root rounded up, or set `columns` from 1 to 16. A complete read with more groups reports its distinct count. Each read uses the frame reader's 100,000-row limit. An incomplete read cannot establish the count.

This follows the faceting and scale-resolution conventions of Vega-Lite, Observable Plot's facet channels and ggplot2's wrapped panels.

## Include the grid in dashboard context

Each cell mounts in its own React root. Pass the same authorized `dashboardContext` used by the rest of the dashboard to include the grid. Wrapping the container in a provider alone leaves the grid out.

```ts
import { createDashboardContext, mountFacetGrid } from 'vizfootprint-ui';

const dashboardContext = createDashboardContext();
const grid = mountFacetGrid(element, {
  view, table: 'measurements', callbacks: dotsCallbacks, current: () => permitted, dashboardContext,
});
await grid.update(renderState);
const prior = dashboardContext.read();
// After a filter, draw the current state and read the changes for the same recipient.
await grid.update(nextState);
const packet = dashboardContext.forTurn(prior);
```

The grid occupies one chart slot under the original view ID. Its `facets` field carries the scale policy, membership and up to 16 panels in display order. Each panel reports its permitted row count. The painted count and omitted count remain absent while the marks are still drawing. Subscribe to the dashboard for that later update. A panel ID is opaque and local to its view and current read scope. It lasts while the group stays mounted. Use the chart's view for interactions.

An observed-only membership is partial. A missing grant, incomplete window or refused grid replaces the picture with an unavailable description. Its `facets: null` still requires the grid grant because the notice may report a group count. A single undrawable panel is marked unavailable in its own entry. Captions longer than 160 characters are withheld and marked partial. With `includeValues: false`, all panel captions and domains are withheld, as are literal selections and hover keys.

Replace the source object and call `update` when access changes. Unmounting removes the grid from context. Start a new dashboard and discard retained snapshots when the authorized recipient or grant changes.
