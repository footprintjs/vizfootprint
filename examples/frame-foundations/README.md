# Chart frames in a dashboard

This example mounts real bars and lines through the public React components. The host keeps
one dashboard context and lets `ChartFrame` observe its container. The [host](host.jsx)
also supplies each line's y binding to `VizFrame` and places an SVG decoration over the bars.

From a consumer with `vizfootprint`, `vizfootprint-ui`, React, React DOM, esbuild,
`playwright-core` and a local Chromium installation, run

```sh
node /path/to/vizfootprint/examples/frame-foundations/check.mjs
```

Set `CHROME` to the browser executable if Playwright has no local Chromium. The check resolves
the consumer's packages and stylesheet, bundles in memory and blocks network requests.

- **F1** — Shrinking to zero width or height retires the chart descriptions and the pointer.
  On reveal, the previous mark token is refused and a fresh one points at the bar.
- **F2** — The visible warning fits at 320 px, including inside a cockpit cell.
  The accessible name and the dashboard description contain the same warning.
  The left and right bindings identify both units. A shared scale needs no warning.
- **F3** — A click, a drag and keyboard actions hit the same bars through an SVG overlay.
  Use a data layer for interactive marks. Keep decorative overlays free of focusable controls.
