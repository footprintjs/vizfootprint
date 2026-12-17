# Dense lines and scatter plots

[Prepare a plot without React](../../../src/dense/README.md) or load `vizfootprint/ui/dense` for a numeric plotting surface with a separate SVG selection overlay. The host supplies the axis labels and units. Each chart takes a stable prepared plot. A selection can change rings and the dashboard description without rebuilding the projected centers, point index or base drawing.

```tsx
import { useMemo, useState, useSyncExternalStore } from 'react'
import { createLiveTable } from 'vizfootprint/live'
import { prepareDenseData } from 'vizfootprint/dense'
import { VizDense } from 'vizfootprint/ui/dense'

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
    width: 640, height: 240, kind: 'line', sampling: 'bucket-envelope', budget: 320,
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

## Preparing a plot asynchronously

Use `prepareDensePlotAsync` for a new snapshot when you want to choose where sorting, windowing, reduction and projection run. It returns the same `DensePlot` consumed by `VizDense`. The browser executor starts a worker only when a job takes that route.

```ts
import { createBrowserExecution } from 'vizfootprint/execution/browser'
import { prepareDensePlotAsync, type DenseSnapshot } from 'vizfootprint/dense'

const executor = createBrowserExecution()

export function prepareReadings(snapshot: DenseSnapshot, signal: AbortSignal) {
  return prepareDensePlotAsync(snapshot, {
    kind: 'line', width: 640, height: 240, sampling: 'bucket-envelope', budget: 320,
  }, { executor, key: 'amplitude', signal })
}
```

Await the returned promise before displaying the plot. Reuse the executor, give each chart its own key and cancel outstanding work with an `AbortController` when the chart unmounts or loses access. A newer job with the same key supersedes a pending one. Handle cancellation in the caller and discard any picture whose original snapshot is no longer current. Call `executor.close()` when its owner is finished.

The caller validates and detaches the source before sending a disposable buffer of numeric x and y coordinates. Missing y values travel as gaps. IDs and other row fields stay local. A worker receives the coordinates and chart settings, so only use a worker authorized to see those measurements. The caller reconnects returned positions to the captured rows, assembles exact bucket details and builds the local picking index. Small jobs can run inline. For repeated windows over the same snapshot, `prepareDenseData` reuses the sorted data and avoids a new transfer per change.

Pass `createBrowserExecution({ strategy: 'sliced' })` to keep the calculation on the page and yield between steps. The [numeric kernel](../../../src/execution/dense/README.md#cooperative-execution) splits row preparation and sorting into blocks. Cancellation can stop a later step. A single reduction or projection, the initial snapshot copy and the final local index construction can still occupy the page for their full duration.

## Sampling and exact measurements

Pass any `{version, rows}` with a nonnegative safe integer version, unique string IDs, finite numeric x values and numeric or null y values. Projection uses linear axes and six drawing units of padding. Width and height are integer units between 16 and 8,192. The surface shrinks proportionally in a narrower container.

- `kind: 'scatter'` keeps finite points in source order and requires `sampling: 'none'`, the default.
- `kind: 'line'` orders by x and retains source order on ties. Null and nonfinite y values break runs. Irregular spacing alone does not create gaps. Each run keeps its first and last point. A singleton draws as one dot.
- `'minmax'` keeps each interior bucket's low and high observations in order. `'lttb'` picks one observation with the largest triangle area using the last pick and the average of the following bucket. Both partition by observation count within runs. For continuous measurements with spikes, use min/max to preserve both extremes.
- `'bucket-envelope'` uses a target count. Earlier callers can use `'m4'` for the same rule. The summary keeps the name the caller passed. The reducer divides each reduced run's own x range into equal-width buckets. Each occupied bucket retains its first, last, lowest and highest measured observations in line order. A tied extreme uses the earliest observation. A point filling multiple roles appears once. A repeated x stays in one bucket within its run. This preserves spikes and the observations at the edges of irregularly spaced groups.
- For the modes above, `budget` defaults to drawing width. The reducer reserves up to four slots per run for the budgeted envelope or min/max and up to three for LTTB, then distributes the remaining slots across runs. Runs that fit keep every point. The budgeted envelope uses one bucket per four allocated slots when reducing a run. Empty buckets and overlapping roles can produce fewer points. Keeping separate runs and their minima can exceed a small target. Unsampled plots ignore the budget.
- Choose `sampling: 'm4-pixel'` on a line to keep the first, last and earliest low and high observations in each occupied drawing column of each run. All runs use the same x domain, including any empty margins of `xRange`. A point filling several roles appears once. Short runs follow the same rule. A gap starts a separate bucket even within one column. The inclusive right edge belongs to the last column.
- `'m4-pixel'` accepts a shared positive integer `budget` and derives its actual target from the drawing width. A 640-unit plot has 628 columns after padding and reports a nominal target of 2,512 positions using `4 * (width - 12)`. Gaps can raise the count by up to four positions per additional run. Choose `'bucket-envelope'` for an independent target. Columns follow the specified plot width regardless of CSS scaling or device pixel ratio.

Read `plot.summary` for actual counts, sampling method, target and largest bucket. `plot.points` and `plot.starts` describe the rendered observations and run boundaries. `plot.mark(id)` returns a displayed center. `plot.detail(id)` returns all original `{id, x, y}` values in that mark's bucket, or an empty list for an absent mark. Several retained marks can share a bucket. Deduplicate by ID before combining buckets.

Use `data.row(id)` for a single exact observation anywhere in the prepared snapshot, including a gap or a point omitted from the picture. Unknown IDs return `undefined`. To show an exact unsampled citation, narrow the x window and use `sampling: 'none'`. Check that `plot.mark(id)` exists before pointing. A missing value has no displayed center. Request authorized live data before answering a new measurement question.

## Interaction and context

A tap returns all nearest displayed IDs tied within eight drawing units. A drag of at least four units selects centers inside a closed rectangle. Empty results give an empty list. Use arrow keys, Home and End to move through observations, Enter or Space to pick one exact ID. Previewing a different observation leaves the selection unchanged. The host supplies the visible `selected` IDs. Hidden IDs never substitute a nearby point.

A new plot cancels an active drag. Use [the live table](../../../src/live/README.md) to guard against a data change before the next render. Supply `live` to announce missing versions and pending counts. Keep a [dashboard context](../chartContext/README.md) around linked views and set its `dataVersion` to the committed snapshot version. Use distinct view IDs. The chart registers the actual renderer, version, counts, sampling, highlights and actions. Existing context limits and value redaction apply. Pass only authorized public labels and IDs to the chart.

## Choosing the renderer

`auto` draws up to 2,000 displayed centers in SVG and uses Canvas for larger pictures. Override with `svg`, `canvas`, `webgl` or [an opt-in `offscreen` worker](offscreen/README.md). The WebGL option requests a browser context and can use software rendering. A missing or lost WebGL context falls back to Canvas, then SVG if needed. Check `data-renderer` on the chart or `details.renderer` in context. Use `svg` for server-only markup. Canvas, WebGL and the offscreen worker paint on mount.

## Color changes

All four surfaces use the [theme](../theme/README.md) series color `tokens.colors.groupBlue` (`--vzf-group-blue`). For a host variable, set `tokens={{ colors: { groupBlue: 'var(--line)' } }}` on `VizTheme`. SVG inherits the color. Both Canvas renderers repaint their cached paths and WebGL updates the color uniform while keeping its program and vertex buffer. A selection change alone updates the SVG overlay.

Both Canvas renderers and WebGL read the computed color on mount, after ancestor attribute changes such as a class or inline style, and when the system color scheme changes. They do not track CSS keyframe animations or direct edits to stylesheet rules. Without theme CSS the fallback is the light palette.

## Checking a build

In the repository, run `node bench/dense/run.mjs` after building. It checks 100,000 scatter points, a linked view, both dashboard descriptions, keyboard navigation and a single callback per action. It compares changing the overlay alone with forcing a redraw of the same base geometry. Timings cover pointer release through the second animation frame callback. They are local proxies for paint and exclude initial projection.
