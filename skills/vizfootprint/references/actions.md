# Show the action

For custom replay controls, load History Binding
from `vizfootprint-ui/history`. Use the confirmed cursor and display any refusal
before retrying. Request recent parents with `openHistoryPages` from
`vizfootprint/session` when you only need a short list.

## One selection, several responses

Bind each view with `useViewInteractions(view, address, { hover })` from
`vizfootprint-ui`. Share one `createDashboardHover()` per authorized dashboard.
Only views on the matching table receive the row preview. For a relation
across tables the host must supply approved record keys.

| Gesture | What changes | New history steps |
| --- | --- | --- |
| Hover, focus or point | Temporary emphasis | 0 |
| Drag the `DataTime` control or use its arrows | Draft period | 0 |
| Release the slider or press Enter on a new period | Send `period.select('year', next)` | 1 when accepted |
| Select a mark or brush an interval | Send the chart emission through `onEmit` | 1 when accepted |
| Seek to a recorded step | Rebuild linked views at the cursor | 0 |

Declare each link once on the dashboard. Use `keep` to filter rows, `bright`
to emphasize matches, `domain` to follow a range and `selection` to draw
a mirrored choice. With `linkDefault: 'none'`, an unlinked trend keeps all
years. Call `clear()` on the source and let each link apply its clear rule.

Use `createDashboardContext({ includeHover: false })` for a committed-only
chart description. After a change, wait for the accepted render and read
fresh evidence before pointing again. A preview grants no permission to
read or change records.

## Agent actions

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
