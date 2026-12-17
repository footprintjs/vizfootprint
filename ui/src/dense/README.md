# Dense lines and scatter plots

Load `vizfootprint/ui/dense` for a numeric plotting surface with a separate SVG selection overlay. The host supplies the axis labels and units. Each chart takes a stable prepared plot. A selection can change rings and the dashboard description without rebuilding the projected centers, point index or base drawing.

```tsx
import { useMemo, useState, useSyncExternalStore } from 'react'
import { createLiveTable } from 'vizfootprint/live'
import { prepareDenseData, VizDense } from 'vizfootprint/ui/dense'

const feed = createLiveTable({
  maxRows: 100_000,
  rows: Array.from({ length: 10_000 }, (_, x) => ({
    id: String(x), x, y: x === 5000 ? null : Math.sin(x / 100),
  })),
})

function Readings() {
  const snapshot = useSyncExternalStore(feed.subscribe, feed.read)
  const live = useSyncExternalStore(feed.subscribe, feed.status)
  const data = useMemo(() => prepareDenseData(snapshot), [snapshot])
  const [zoom, setZoom] = useState(false)
  const plot = data.plot({
    width: 640, height: 240, kind: 'line', sampling: 'm4', budget: 320,
    xRange: zoom ? [4500, 5500] : undefined,
  })
  const [pick, setPick] = useState<{ version: number, ids: readonly string[] }>()
  const ids = pick?.version === snapshot.version ? pick.ids : []
  return <>
    <button onClick={() => setZoom(!zoom)}>{zoom ? 'Show all' : 'Zoom near the gap'}</button>
    <VizDense label="Amplitude by sample" viewId="amplitude" plot={plot}
      live={live} renderer="auto" selected={ids} onPick={(ids, version) => {
        if (feed.select(snapshot, ids).ok) setPick({ ids, version })
      }} />
    <p>{plot.summary.drawn} of {plot.summary.input} points drawn.
      {live.missing && ' Waiting for version ' + live.missing}</p>
    {ids.length === 1 && <pre>{JSON.stringify(data.row(ids[0]!))}</pre>}
  </>
}
```

## Preparing a snapshot

For a single picture, call `prepareDensePlot(snapshot, options)`. For repeated renders or zooming, prepare the snapshot once with `prepareDenseData(snapshot)`. It validates and copies only the ID and coordinates. If x is already ordered, line plots skip sorting. Otherwise the first line plot builds a stable order that later windows reuse. Scatter plots always retain the original order.

`data.plot(options)` returns the same plot and pick index for consecutive calls with equivalent options. Resizing reuses the current observations and run boundaries, then projects and indexes the displayed marks again. The handle caches only the latest window and plot. Each new snapshot needs its own handle, even when IDs or versions repeat. In React, key the memo by the immutable snapshot object. Discard old handles and selections when the data or authorization scope changes.

For a line, `xRange: [left, right]` fixes the horizontal domain to an inclusive window with finite bounds in ascending order. Equal bounds include every observation at that x. The window contains only the original observations inside it. There is no interpolation at the edges. The y domain, point and gap counts, and sampling apply to that window. Omit `xRange` to show the full series.

## Sampling and exact measurements

Pass any `{version, rows}` with a nonnegative safe integer version, unique string IDs, finite numeric x values and numeric or null y values. Projection uses linear axes and six drawing units of padding. Width and height are integer units between 16 and 8,192. The surface shrinks proportionally in a narrower container.

- `kind: 'scatter'` keeps finite points in source order and requires `sampling: 'none'`, the default.
- `kind: 'line'` orders by x and retains source order on ties. Null and nonfinite y values break runs. Irregular spacing alone does not create gaps. Each run keeps its first and last point. A singleton draws as one dot.
- `'minmax'` keeps each interior bucket's low and high observations in order. `'lttb'` picks one observation with the largest triangle area using the last pick and the average of the following bucket. Both partition by observation count within runs. For continuous measurements with spikes, use min/max to preserve both extremes.
- `'m4'` divides each reduced run into equal-width x buckets. Each occupied bucket retains its first, last, lowest and highest measured observations in line order. A tied extreme uses the earliest observation. A point filling multiple roles appears once. A repeated x stays in one bucket within its run. This preserves spikes and the observations at the edges of irregularly spaced groups.
- `budget` defaults to drawing width. The reducer reserves up to four slots per run for M4 or min/max and up to three for LTTB, then distributes the remaining slots across runs. Runs that fit keep every point. M4 uses one bucket per four allocated slots when reducing a run. Empty buckets and overlapping roles can produce fewer points. Keeping separate runs and their minima can exceed a small target. Unsampled plots ignore the budget.

Read `plot.summary` for actual counts, sampling method, target and largest bucket. `plot.points` and `plot.starts` describe the rendered observations and run boundaries. `plot.mark(id)` returns a displayed center. `plot.detail(id)` returns all original `{id, x, y}` values in that mark's bucket, or an empty list for an absent mark. Several retained marks can share a bucket. Deduplicate by ID before combining buckets.

Use `data.row(id)` for a single exact observation anywhere in the prepared snapshot, including a gap or a point omitted from the picture. Unknown IDs return `undefined`. To show an exact unsampled citation, narrow the x window and use `sampling: 'none'`. Check that `plot.mark(id)` exists before pointing. A missing value has no displayed center. Request authorized live data before answering a new measurement question.

## Interaction and context

A tap returns all nearest displayed IDs tied within eight drawing units. A drag of at least four units selects centers inside a closed rectangle. Empty results give an empty list. Use arrow keys, Home and End to move through observations, Enter or Space to pick one exact ID. Previewing a different observation leaves the selection unchanged. The host supplies the visible `selected` IDs. Hidden IDs never substitute a nearby point.

A new plot cancels an active drag. Use [the live table](../../../src/live/README.md) to guard against a data change before the next render. Supply `live` to announce missing versions and pending counts. Keep a [dashboard context](../chartContext/README.md) around linked views and set its `dataVersion` to the committed snapshot version. Use distinct view IDs. The chart registers the actual renderer, version, counts, sampling, highlights and actions. Existing context limits and value redaction apply. Pass only authorized public labels and IDs to the chart.

## Choosing the renderer

`auto` draws up to 2,000 displayed centers in SVG and uses Canvas for larger pictures. Override with `svg`, `canvas` or `webgl`. The WebGL option requests a browser context and can use software rendering. A missing or lost WebGL context falls back to Canvas, then SVG if needed. Check `data-renderer` on the chart or `details.renderer` in context. Use `svg` for server-only markup. Canvas and WebGL paint on mount.

## Color changes

All three surfaces use the [theme](../theme/README.md) series color `tokens.colors.groupBlue` (`--vzf-group-blue`). For a host variable, set `tokens={{ colors: { groupBlue: 'var(--line)' } }}` on `VizTheme`. SVG inherits the color. Canvas repaints its cached paths and WebGL updates the color uniform while keeping its program and vertex buffer. A selection change alone updates the SVG overlay.

Canvas and WebGL read the computed color on mount, after ancestor attribute changes such as a class or inline style, and when the system color scheme changes. They do not track CSS keyframe animations or direct edits to stylesheet rules. Without theme CSS the fallback is the light palette.

## Checking a build

In the repository, run `node bench/dense/run.mjs` after building. It checks 100,000 scatter points, a linked view, both dashboard descriptions, keyboard navigation and a single callback per action. It compares changing the overlay alone with forcing a redraw of the same base geometry. Timings cover pointer release through the second animation frame callback. They are local proxies for paint and exclude initial projection.
