# Heatmaps

Layout projects columns and rows. The chart uses the same cells for hit testing, keyboard access and descriptions. A missing value has no count.

[chart](chart.tsx) · [layout](layout.tsx) · [types](types.ts)

## One cell, one selection

Supply `{ x0, x1, y, count }` for each cell, with numeric or ISO date edges on x and categories on y. The host can compute `equalWidthBins` on all rows and call `recountBins` for each filtered category. Keep the edges fixed while a selection is active.

A press or keyboard activation emits one cell action over the x interval and y value together. `binRange` excludes a shared upper edge and includes the last upper edge. Every cell covered by the current selection can be outlined. Only the exact matching cell exposes `aria-pressed` and clears both sides on a repeat press.

Use the shared sequential ramp for positive counts. A measured zero gets a neutral fill and dashed boundary. Keep a missing cell distinct from a measured zero. The x picker offers numbers and dates. The y picker offers string and numeric categories.

Run `node_modules/.bin/vitest run ui/src/charts/VizHeatmap.test.tsx` from the repository root.
