# Show the action

| Request | Use | Check |
| --- | --- | --- |
| Show this bar | `chart_context`, then `point_at_mark` | Current snapshot and mark from the same read. Require `ok` and `display === 'shown'`. |
| Hover | The enabled session hover or a scoped chart action | Clear the agent hover separately. Preserve the person's hover. |
| Filter or brush | A host-approved typed selection or interval | Confirm the viewer accepted and check the resulting session state. |

When the reply can resize the plot, set `pointBeforeAnswer: true` and await the final tool result before rendering the reply. A landing callback can precede a cancellation.

For the bar reader, attach `screen.bar(viewId)` to each enrolled `VizBar`. It can refuse a hidden chart, an oversized picture or a stale snapshot. Re-read once after `refresh_context` and resolve the target again. Stop on a second failure. Do not give the model a CSS selector or coordinates.

For a prepared change, use `createVizChartActions(port, options)` with a trusted revision, abort signal, placement and approval handler. The host chooses a typed target via `offer(action)`. An issued ticket goes to `perform(ticket)` once. Abort outstanding work when the viewer, scope or dashboard changes. Test refusal, ambiguous labels, redraw before approval and cancellation.

Use the [dashboard example](../examples/dashboard.mjs) for a complete conversation. The optional `investigation` setting on `createVizDashboardAssistant` accepts `compare`, `trend` or `distribution`. Call `prepare(true)` only after the prior turn was acknowledged and retained. Dispose on viewer change.

For individual grouped bars use `markScreen={assistant.marks(id)}` on VizBar. For a scatter, line, histogram, box plot, map, network, heatmap or table bind `screen={assistant.marks(id)}`. A table also requires `screenColumns` naming a visible label and numeric measure. With `pages: true`, follow `nextOffset` for the chart in question. Each page replaces prior pointing IDs. Never rank an incomplete set as though every mark was read.
