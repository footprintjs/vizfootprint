# Dense lines and scatter plots

Load `vizfootprint/ui/dense` for a numeric plotting surface with a separate SVG selection overlay. The host supplies the axis labels and units. Each chart takes a stable prepared plot. A selection can change rings and the dashboard description without rebuilding the projected centers, point index or base drawing.

```tsx
import { useMemo, useState, useSyncExternalStore } from 'react'
import { createLiveTable } from 'vizfootprint/live'
import { prepareDensePlot, VizDense } from 'vizfootprint/ui/dense'

const feed = createLiveTable({
  maxRows: 100_000,
  rows: Array.from({ length: 10_000 }, (_, x) => ({
    id: String(x), x, y: x === 5000 ? null : Math.sin(x / 100),
  })),
})

function Readings() {
  const snapshot = useSyncExternalStore(feed.subscribe, feed.read)
  const live = useSyncExternalStore(feed.subscribe, feed.status)
  const plot = useMemo(() => prepareDensePlot(snapshot, {
    width: 640, height: 240, kind: 'line', sampling: 'minmax', budget: 320,
  }), [snapshot])
  const [pick, setPick] = useState<{ version: number, ids: readonly string[] }>()
  const ids = pick?.version === snapshot.version ? pick.ids : []
  return <>
    <VizDense label="Amplitude by sample" viewId="amplitude" plot={plot}
      live={live} renderer="auto" selected={ids} onPick={(ids, version) => {
        if (feed.select(snapshot, ids).ok) setPick({ ids, version })
      }} />
    <p>{plot.summary.drawn} of {plot.summary.input} points drawn.
      {live.missing && ' Waiting for version ' + live.missing}</p>
    {ids.length === 1 && <pre>{JSON.stringify(plot.detail(ids[0]!))}</pre>}
  </>
}
```

## Sampling and exact measurements

Pass any `{version, rows}` with a nonnegative safe integer version, unique string IDs, finite numeric x values and numeric or null y values. Projection uses linear axes and six drawing units of padding. Width and height are integer units between 16 and 8,192. The surface shrinks proportionally in a narrower container.

- `kind: 'scatter'` keeps finite points in source order and requires `sampling: 'none'`, the default.
- `kind: 'line'` orders by x and retains source order on ties. Null and nonfinite y values break runs. Irregular spacing alone does not create gaps. Each run keeps its first and last point. A singleton draws as one dot.
- `'minmax'` keeps each interior bucket's low and high observations in order. `'lttb'` picks one observation with the largest triangle area using the last pick and the average of the following bucket. Both partition by observation count within runs. For continuous measurements with spikes, use min/max to preserve both extremes.
- `budget` defaults to drawing width. The reducer allocates spare capacity across runs. For a long run, min/max needs at least four slots, LTTB needs three. Preserving gaps, endpoints and these minima can exceed the target. Equal extrema or odd budgets can produce fewer points. Unsampled plots ignore the budget.

Read `plot.summary` for actual counts, sampling method, target and largest bucket. `plot.points` and `plot.starts` describe the rendered observations and run boundaries. `plot.mark(id)` returns a displayed center. `plot.detail(id)` returns all original `{id, x, y}` values in that mark's bucket, or an empty list for an absent mark. Both min/max extrema in a bucket share its membership. Deduplicate by ID before combining buckets. Request authorized live data before answering a new measurement question.

## Interaction and context

A tap returns all nearest displayed IDs tied within eight drawing units. A drag of at least four units selects centers inside a closed rectangle. Empty results give an empty list. Use arrow keys, Home and End to move through observations, Enter or Space to pick one exact ID. Previewing a different observation leaves the selection unchanged. The host supplies the visible `selected` IDs. Hidden IDs never substitute a nearby point.

A new plot cancels an active drag. Use [the live table](../../../src/live/README.md) to guard against a data change before the next render. Supply `live` to announce missing versions and pending counts. Keep a [dashboard context](../chartContext/README.md) around linked views and set its `dataVersion` to the committed snapshot version. Use distinct view IDs. The chart registers the actual renderer, version, counts, sampling, highlights and actions. Existing context limits and value redaction apply. Pass only authorized public labels and IDs to the chart.

## Choosing the renderer

`auto` draws up to 2,000 displayed centers in SVG and uses Canvas for larger pictures. Override with `svg`, `canvas` or `webgl`. The WebGL option requests a browser context and can use software rendering. A missing or lost WebGL context falls back to Canvas, then SVG if needed. Check `data-renderer` on the chart or `details.renderer` in context. Use `svg` for server-only markup. Canvas and WebGL paint on mount.

In the repository, run `node bench/dense/run.mjs` after building. It checks 100,000 scatter points, a linked view, both dashboard descriptions, keyboard navigation and a single callback per action. It compares changing the overlay alone with forcing a redraw of the same base geometry. Timings cover pointer release through the second animation frame callback. They are local proxies for paint and exclude initial projection.
