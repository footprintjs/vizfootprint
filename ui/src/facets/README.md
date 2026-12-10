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

The grid normally names only groups observed in the permitted view. To retain an empty cell after filtering, the host can also supply `readUniverse(viewId, query)` on that same scope. Authorize the unfiltered membership read for that view separately. The query requests only the facet column of the named table. A complete universe and view window must agree on cursor and table version. A partial, refused or late result yields an explicit status. A category absent from both reads has no panel.

Group panels use the existing group-value order and typed identities. Each caption names the group and its visible row count. `MAX_FACETS` is 16, the number of interactive charts in a four-by-four comparison. The default column count is the square root rounded up, or set `columns` from 1 to 16. A complete read with more groups reports its distinct count. Each read uses the frame reader's 100,000-row limit. An incomplete read cannot establish the count.

This follows the faceting and scale-resolution conventions of Vega-Lite, Observable Plot's facet channels and ggplot2's wrapped panels.
