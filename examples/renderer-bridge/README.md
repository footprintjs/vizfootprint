# Point at a bar in an existing chart

The same two charts run in [VizBar](native.jsx), [Airbnb visx](visx.jsx) and [Highcharts](highcharts.js). In each example the host owns selection, keyboard input and viewer access. The screen tools can read the displayed measures and briefly point at one. The two West bars have different values.

## Run from local packages

Use Node 22 or 24, npm and a Playwright 1.61.1 Chromium installation. To use a local Chrome executable instead, set `CHROME` to its full path.

```sh
node examples/renderer-bridge/smoke.mjs /path/to/core.tgz /path/to/ui.tgz
```

This creates a temporary project, installs the two local Viz archives and pinned example dependencies, compiles [the public TypeScript caller](contract.tsx), runs Chromium, prints JSON and removes the project. No server, model, external dataset or published Viz package is needed. The renderer libraries stay in the example install. Use your own Highcharts license as applicable.

For an interactive page append `native`, `visx` or `highcharts` to the command. Click **Read charts**, then **Point to most returns**. The ring lands on West in Returns. Select that bar with Enter and clear it with Space. Read again, change sales, and try pointing from the earlier snapshot. The page asks for fresh context. Revoke access to block further reads.

## Bind a chart

The [host](dashboard.js) registers each approved chart with `createVizScreenTools` from `vizfootprint-ui/pointer`. In your application, change `revision()` whenever the viewer, grant, data or history changes. Return null while access is unavailable. Dispose the tools when the viewer leaves. The example keeps the revision stable during a redraw to test the independent picture check.

**Highcharts** uses the mounted single-series categorical SVG column or bar chart.

```js
const stop = attachHighcharts(tools.marks(viewId), chart, Highcharts.addEvent);
```

Use string categories and a distinct x position per point. Attach after the initial draw. The adapter follows render events and detaches on destroy. Call `stop()` to stop sharing earlier. The adapter reads each point’s own graphic, category, y value and selection. It skips hidden, null and out-of-range points in the current series window. A pending value update requires redraw. Use settled charts with animation disabled. Stacked, boosted, grouped and custom transformed plots are outside this example.

**visx** uses the React refs of the SVG and its actual Bar rectangles.

```jsx
const refs = useMemo(() => attachVisx(screen), [screen]);
return <svg ref={refs.root}>
  {rows.map(row => <Bar key={row.id} {...geometry(row)}
    innerRef={refs.bar({ key: row.id, label: row.category, measure: row.count })} />)}
</svg>;
```

Pass `tools.marks(viewId)` as `screen`. Bind only the visible bars you intend to share. Supply distinct keys and labels and, if drawn, the current `outline` of each bar. Keys and element references stay in the browser. Unmounting the root detaches the reader.

## Reading the benchmark

The runner checks a real DOM hit, selection, paging, stale data, obstruction, access revocation and teardown. It also checks clipped Highcharts columns and a delayed redraw. Bundle figures cover minified browser JavaScript and its gzip size, with shared CSS reported separately. The connected version adds the screen tools and example controls. The plain version draws the same charts with keyboard selection. The unused optional DuckDB import stays external.

Timings use 30 batches of ten operations after five warmup batches and report median and p95 time per call. Redraw changes one value and forces layout. Point measures an immediate cue on a current snapshot. These are local scripting and layout timings for eight bars. They exclude frame presentation, network, model calls and animation.
