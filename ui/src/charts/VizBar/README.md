# Bar charts

Layout binds categories, values and grouped series to slots. The chart handles gestures, reports geometry and draws the bars. Keep mark IDs aligned with the selected field.

[chart](chart.tsx) · [layout](layout.tsx)

## Counts and selection

Supply counts by category and recompute them when another view filters the data. The chart draws the supplied heights. An explicit selection controls the outline. Otherwise the view's live clause supplies it.

A point or set only outlines a slot holding its typed value. For example, `{ category: '7', cell: 7, count: 1 }` matches numeric `7`. Omit `cell` for the text category `'7'`. An additive press preserves selections outside the displayed slice.

A press passes a typed slot value through `clickEmission`. Press the selected value again to clear, use a modifier to toggle membership, or drag across bars to select a run. Track category identities during a drag because polling can reorder the data. A slot with no value or several possible values needs an explanation instead of a guessed selection.

The transparent pointer target can cover the slot vertically even for a short bar. Bound the width to the slot so a press cannot land on a neighbour. Warn about crowded marks when the slot is narrower than the target size. Keep the visible geometry proportional to the measurements.

The category label delegates re-encoding to the host when provided, otherwise it opens the built-in picker. In a two-scale frame, a bar takes the left count axis starting at zero.

Use the shared margin from [chartPads.ts](../chartPads.ts) when aligning this chart in a frame.

Run `node_modules/.bin/vitest run ui/src/charts/VizBar.coverage.test.tsx` from the repository root.
