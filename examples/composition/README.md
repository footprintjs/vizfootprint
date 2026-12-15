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

## Shared interactions

[Orders](orders.jsx) uses one session to control a year, a histogram and
the matching detail bars. Focus a bin to preview the orders it counts.
Press Enter to select its interval. Preview the next year with an arrow
key and press Enter to commit. Seeking back restores the original bars.
An unlinked summary chart keeps all years throughout.

The receiver retains the authorized snapshot for each turn. With
`includeHover: false`, previews produce an empty change list. The confirmed
bin and year each change only the histogram and details. The unlinked
summary stays out of those updates. Discard the retained snapshot when
the conversation, authorized viewer or grant changes.

Run the [browser check](interactions.mjs) from the same installed project
as above, with packages built from this revision.

```sh
node /path/to/vizfootprint/examples/composition/interactions.mjs
```

The fixture owns a single authorized dataset. A multi-user host should
dispose its bindings and context on a change of viewer or grant.
