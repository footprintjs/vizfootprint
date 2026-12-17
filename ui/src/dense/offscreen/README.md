# Drawing a dense plot in a worker

Choose `renderer: 'offscreen'` to draw the Canvas 2D paths on a dedicated worker. The chart loads this option only when mounted in a browser. The default `auto` mode keeps its existing SVG and Canvas choices.

```js
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { prepareDensePlot, VizDense } from 'vizfootprint/ui/dense'

const rows = Array.from({ length: 50000 }, (_, x) => ({
  id: String(x), x, y: x === 12000 ? null : Math.sin(x / 200)
}))
const plot = prepareDensePlot({ version: 1, rows }, {
  kind: 'line', width: 800, height: 300
})

createRoot(document.querySelector('#reading')).render(createElement(VizDense, {
  label: 'Amplitude by sample', plot, renderer: 'offscreen',
  onPick(ids, version) { console.log(ids, version) }
}))
```

## Serving the worker

By default, the browser loads `dense-worker.js` beside the UI module. Keep the package’s `ui/dist` modules together. If your bundler relocates the modules, copy `ui/dist/dense-worker.js` from the same installed package to a same-origin URL allowed by your worker policy. Supply a stable factory to the chart.

```js
const offscreen = () => new Worker('/assets/dense-worker.js', { type: 'module' })

function chart(plot) {
  return createElement(VizDense, { label: 'Reading', plot, renderer: 'offscreen', offscreen })
}
```

The factory returns a new dedicated worker on each call. The chart owns the port and terminates it when unmounted, replaced or switched to another renderer. A different factory starts a fresh worker. Each worker gets transferable copies of the projected x and y centers, run boundaries, dimensions, mark kind and computed color. Only use a worker trusted with that picture. The page keeps the row IDs, detail lookup, pick index, SVG selection overlay and keyboard controls. [Preparing the plot](../README.md#preparing-a-snapshot) is a separate step.

## Reading the result

A new plot clears the previous bitmap, even if its version and size match. While the frame is pending the overlay has `aria-busy="true"` and the dashboard reports `Drawing in progress` with no selection actions. With `onPick` and a nonempty plot, the slider keeps keyboard focus and its tab stop. It announces that drawing is in progress, sets `aria-disabled` and ignores picks during that time. Once the frame arrives the page draws it and enables picks for that exact plot. A focused slider starts at its first displayed point, including after a Canvas fallback. The chart keeps at most one draw in flight and one latest request waiting. It discards superseded replies and closes each bitmap after use. Theme changes reuse paths in the worker. Selection changes update only the overlay.

Inspect `data-renderer` on the chart or `details.renderer` in the dashboard. A missing browser feature, failed worker, lost context, or a five-second wait for the module or an individual draw switches the chart to local Canvas, then SVG if necessary. Use `svg` for server-only markup. Small plots may render faster on the page because transferring a picture and starting a worker both take time.
