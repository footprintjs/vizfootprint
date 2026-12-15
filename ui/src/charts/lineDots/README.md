# Line markers

Use `<VizLine data={points} dots="ends" />` to mark where each series starts and stops. The stock renderer accepts `lineRenderer({ dots: 'ends' })`. A line layer can set its own mode in `layeredRenderer({ layers: { trend: { kind: 'line', dots: 'ends' } } })`.

Omitting `dots` or choosing `all` draws a marker with a tooltip for each plotted mean. With `ends`, a one-point run gets one marker and a longer run gets its first and last. An empty category splits a run. Numeric and date axes connect the available points in order across uneven spacing. With `none`, a singleton has no visible mark or marker tooltip. The x-axis tap and brush keep using the underlying data in every mode.

[Marker selection](markers.ts) receives the same runs that the line chart uses to draw paths. [Chart tests](https://github.com/footprintjs/vizfootprint/blob/v9.5.0-beta.2/ui/src/charts/lineDots/lineDots.test.tsx) exercise marker titles, ordering and gestures.
