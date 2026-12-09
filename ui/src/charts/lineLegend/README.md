# Line legends

Use `<VizLine data={points} legend={['East']} />` or `lineRenderer({ legend: ['East'] })` to show a key for East while plotting all series. A list selects present names once in their existing series order. The chart’s accessible description names the entries in an explicit subset. An empty list and `false` hide the key. Omission keeps the standalone chart’s usual legend for two or more series.

A split line can share a frame when its layer supplies `legend: false` or an explicit list, for example `layeredRenderer({ layers: { trend: { kind: 'line', legend: ['East'] } } })`. Omitting that option on a split layer keeps the existing refusal. A frame places each layer’s named key below the plot. Scroll the frame for keys that extend past its height. Its marks and guides share the same plotting rectangle at every width. When composing `VizFrame` directly, a custom layer can supply `seriesKey: { names: ['East'], colorOf }` and pass `legend={false}` and the same `colorOf` to its line.

A key can also show an outline's dash (`seriesKey: { names, colorOf, dashOf }`): each entry is then a short stroke in its colour and dash instead of a square, as an overlaid histogram's groups are drawn (`../groups`).

`series.ts` selects entries and resolves the mark colour. The standalone SVG key is the legend band the scatter draws too ([`../legend`](../legend/README.md)): `layout.ts` there lays it out and `LegendBand.tsx` draws it. `FrameKeys` does not use that band: it is an HTML list of its own. `frameKey.ts` picks names from the layer’s normalized line data and `FrameKeys.tsx` renders the layer lists.

With `selectSeries` enabled, a displayed legend entry with one typed value is a
button for the same series action as its plotted mark. The legend owns the
keyboard stop when the entry is present: its buttons are one stop in the tab
order, a toolbar whose Left and Right arrows move between them. Ambiguous entries stay informational
and consume a legend press without starting an x brush.
