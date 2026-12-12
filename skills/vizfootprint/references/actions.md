# Show the action

| Request | Use | Check |
| --- | --- | --- |
| Show this bar | `chart_context`, then `point_at_mark` | Current snapshot and mark from the same read. Require `ok` and `display === 'shown'`. |
| Hover | The enabled session hover or a scoped chart action | Clear the agent hover separately. Preserve the person's hover. |
| Filter or brush | A host-approved typed selection or interval | Confirm the viewer accepted and check the resulting session state. |

For the bar reader, attach `screen.bar(viewId)` to each enrolled `VizBar`. It can refuse a hidden chart, an oversized picture or a stale snapshot. Re-read once after `refresh_context` and resolve the target again. Stop on a second failure. Do not give the model a CSS selector or coordinates.

For a prepared change, use `createVizChartActions(port, options)` with a trusted revision, abort signal, placement and approval handler. The host chooses a typed target via `offer(action)`. An issued ticket goes to `perform(ticket)` once. Abort outstanding work when the viewer, scope or dashboard changes. Test refusal, ambiguous labels, redraw before approval and cancellation.
