# Context Binding

Keep the renderer you use. Connect its completed draws to the [dashboard context](../chartContext/README.md) and optionally let the [assistant](../pointer/README.md) point at a visible mark. The binding has no React or vendor runtime imports. The app supplies its renderer and decides which values can leave the browser.

[Try four renderers](https://footprintjs.github.io/vizfootprint-demos/recipes/binding/) · [Source for each example](https://github.com/footprintjs/vizfootprint-demos/tree/main/web/site/recipes/binding)

## One connection per mount

```ts
const { bindChartContext, createDashboardContext, expectDashboardCharts, setDashboardPosition } =
  await import('vizfootprint/ui/binding')

const context = createDashboardContext()
const release = expectDashboardCharts(context, ['orders'])
setDashboardPosition(context, { dataVersion: 'week-12', cursor: 0 })
const chart = bindChartContext(context, { viewId: 'orders' })
const description = {
  kind: 'bar' as const, title: 'Orders by region',
  channels: { x: { field: 'region' }, y: { field: 'orders', domain: [0, 50] } },
}

// After drawing four bars
chart.commit({ ...description, marks: 4, omitted: 0 })
const base = context.read()
const first = context.forTurn()

// Before a redraw, then once the filtered bars are on screen
chart.invalidate()
chart.commit({ ...description, marks: 3, omitted: 0 })
const next = context.forTurn(base) // only if the receiver retained the first read

chart.dispose()
release() // when this layout no longer requires the chart
```

An unchanged redraw preserves the description revision. A different count, filter or axis changes it. A change from 19 to 27 on an unchanged axis can leave the description identical. Use measurements for numeric questions. The library sends a full picture when it has no valid base or a delta would save little. Use `applyDashboardUpdate(previous, packet)` to rebuild the picture.

Keep a single position owner. In React, pass the same context to `DashboardContextProvider` and let the provider set the position. Elsewhere, replace the position with `setDashboardPosition` after a confirmed action. Invalidate old charts before loading another dataset. Change the dataset version when replacing it, and keep that version stable through ordinary filtering. Redrawing a chart does not write a history step.

## Draw a network

A network needs more than a description: a press on a line, a walk along the edges, a word for each mark. [Draw your own network](network/README.md) connects all of it to your own nodes and lines. **Experimental.**

## Pick one adapter

Use one of these in place of the manual binding above. Load the adapter at the same time as its renderer. The examples use `description`, `context` and an optional `marks` function from the next section. Omit `marks` for descriptions alone.

### D3

```ts
const { d3Adapter } = await import('vizfootprint/ui/binding/d3')
const adapter = d3Adapter<{ name: string; value: number }>({
  ...description,
  mark: row => ({ key: row.name, label: row.name, measure: row.value }),
})
const binding = bindChartContext(context, { viewId: 'orders', adapter, marks })
const settle = adapter.begin()
const bars = drawBars() // the final joined selection of visible rectangles
settle(svg.node(), bars)
```

Begin before changing the data join. With a transition, call its own settle function only after success. Superseded completions cannot replace the new draw. Return undefined from the projection for omitted marks. Supply any omissions before the join in the third argument to settle. Use SVG rectangles for bars and circles for individual line or scatter points.

A network takes `kind: 'network'`. **Experimental.** Its marks are the nodes, each a circle or a rectangle, and a node's measure is the number of edges that touch it. In a join of groups, pass the shapes: `nodes.select('rect')` carries the datum on. The assistant can then point at a node. This connector says how many nodes there are and nothing of the edges. [Draw your own network](network/README.md) says both and takes the presses. One view has one describer, so give that drawing's `networkSurface` a `sink` or bind this connector, not both.

### visx

```tsx
const { visxAdapter } = await import('vizfootprint/ui/binding/visx')
const adapter = visxAdapter()
const binding = bindChartContext(context, { viewId: 'orders', adapter, marks })
// In the chart component, keep this same adapter across renders.
useLayoutEffect(() => adapter.commit(description))
return <svg ref={adapter.root}>
  {rows.map(row => <Bar key={row.name} {...geometry(row)}
    innerRef={adapter.bar({ key: row.name, label: row.name, measure: row.value })} />)}
</svg>
```

Create the adapter and binding in the mount owner, outside the component render. Use `adapter.point` for individual SVG markers. Count any omissions in the description.

### Highcharts

```ts
const { highchartsAdapter } = await import('vizfootprint/ui/binding/highcharts')
const adapter = highchartsAdapter(chart, Highcharts.addEvent, () => description)
const binding = bindChartContext(context, { viewId: 'orders', adapter, marks })
```

Bind one settled SVG bar or column series. For line or scatter, supply a matching kind and pass `{ marks: 'points' }` as the fourth argument. Each point needs its own graphic. Disable animation or publish only after it settles. Call `chart.redraw()` when metadata changes. Use the same Highcharts instance as the chart.

### Apache ECharts

```ts
const { echartsAdapter } = await import('vizfootprint/ui/binding/echarts')
const adapter = echartsAdapter(chart, () => ({
  description: { ...description, kind: 'scatter' },
  points: rows.map(row => ({
    key: row.name, label: row.name, x: row.name, measure: row.value,
  })),
}))
const binding = bindChartContext(context, { viewId: 'orders', adapter, marks })
```

Use one Cartesian SVG scatter series with uniform circular symbols, no offsets or extra dot graphics. Return the authorized, visible plotted pairs for this render. The adapter checks projected coordinates against the actual markers. Canvas and ambiguous targets are unsupported. Bind after the first settled draw. Invalidate before a deferred redraw.

## Measurements and pointing

```ts
const { createVizDashboardAssistant } = await import('vizfootprint/ui/pointer')
const assistant = createVizDashboardAssistant(context, {
  charts: [{ viewId: 'orders', title: 'Orders by region', field: 'region', unit: 'orders' }],
  revision: () => String(renderRevision), scope: () => conversationAndGrant,
  pointBeforeAnswer: true, showCursor: true,
})
const marks = assistant.marks // pass to bindChartContext when mounting

// After the adapters have committed
const turn = await assistant.prepareWithMeasurements(hasCompleteHistory)
if (turn.current() && turn.measurements.ok) {
  // Deliver turn.packet and turn.measurements together.
  // Acknowledge only after the receiver has retained both.
  turn.acknowledge()
}
```

Advance the render revision when the picture changes. Keep the scope stable for one authorized conversation and dataset. Forget both baselines on access changes, lost history or uncertain delivery. Use a subject from the current reconstructed measurements for [showFinding](../pointer/finding.md). A stale or missing mark cannot confirm a successful point.

- Each mounted chart needs a unique view ID. Required missing, failed and duplicate views are withheld. Check `omittedCharts` before answering.
- For a different renderer, pass a live reader as the second argument to `commit`. Return a `MarkFrame` for this draw or undefined when uncertain. Never attach source rows. Use unique labels, private stable keys, finite measures and one visible element per mark. The existing screen limits apply. The SVG checks cover layout, solid fill and stroke. The host must account for clipping, masks, filters and gradients.
- The words beside the arrow and the table beside a chart write a measure as an amount, `3,775`. A scatter's point is a place on two axes, so the D3, Highcharts and ECharts adapters have it read out with plain digits, and a year stays `2008`. On a mark you describe yourself (D3, visx, ECharts or a reader of your own), set `plain` to choose: `true` for plain digits, `false` for an amount. Set `mean: true` on it where the measure is a mean you worked out, and it is read out rounded, as a line's dot is. The Highcharts adapter reads its marks from the chart and takes neither. The number the assistant receives is the same either way, with every digit.
- `includeValues: false` disables binding to the mark port and omits external details and literal values. Titles, labels, channel names and counts are still public to the context reader. Use trusted metadata. The host owns authorization.
- Call `binding.dispose()` before destroying a renderer. Dispose the assistant when its dashboard closes. The [action binding](../pointer/README.md) remains separate from reading a chart.
