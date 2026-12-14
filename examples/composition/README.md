# Compare observed and expected waits

The [React host](host.jsx) loads `vizfootprint-ui/compose` on demand beside
a built-in trip-count chart. A stem and dot show an observed wait. An SVG
diamond shows a forecast on the same scale. Focus an observation to preview
both marks for that route. Press Enter to select it.

One provider declares the three addresses above Suspense. While the plot is
loading, two addresses are missing and the assistant refuses a complete read.
Changing North from four minutes to six leaves the axes and description
unchanged. The measurement update carries the new value and fresh point IDs.
The host keeps separate description and measurement histories for one local
viewer. In a real app, discard both histories and the link set when the
viewer, dataset or authorization changes.

## Run the browser check

From an installed consumer with matching `vizfootprint` and `vizfootprint-ui`
packages, React, React DOM, esbuild, `playwright-core` and Chromium, run

```sh
node /path/to/vizfootprint/examples/composition/check.mjs
```

Use Node 22 or newer. Set `CHROME` to the browser executable if needed.
The [check](check.mjs) serves the consumer's bundles in memory, blocks
external requests and verifies the actual pointer positions, keyboard
selection, loading, resize recovery and teardown. At 240 pixels it checks
the visible route and series labels. When all four forecasts are missing,
the plot reports those omissions and the three measured waits still
support pointing. No model key is needed.
