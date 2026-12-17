# Histograms

Layout derives spans from complete bins and handles grouped data. The chart shares those edges between keyboard selection, brushing and visible bars.

[chart](chart.tsx) · [layout](layout.tsx) · [types](types.ts)

## Stable bins under a brush

The host computes `{ x0, x1, count }` with numeric or ISO date edges. Use `equalWidthBins` to establish edges and `recountBins` to update counts under filters. Moving the edges during a brush would also move the gesture's target. Skip buckets with unreadable dates.

The horizontal brush owns taps and drags. A drag snaps to the covered buckets and emits one interval. A drag covering no bucket sends nothing. Tapping a bucket selects it and tapping the selected bucket clears with `rawValue: null`. Draw the outline from the view's live interval.

Use `binRange` for the exact counting rule. The usual upper bound is exclusive and is drawn hollow. An interval reaching the last bucket includes its upper bound. An observation at a shared edge belongs only to the right bucket.

The x label offers numeric and date fields. The count is a host aggregate and has no field picker.

Use the shared margin from [chartPads.ts](../chartPads.ts) when aligning this chart in a frame.

Run `node_modules/.bin/vitest run ui/src/charts/VizHistogram.test.tsx` from the repository root.
