# Draw estimates with a confidence ribbon

`XYPlot` draws ordered numeric estimates, their interval and an optional
guide on one pair of axes. The host provides the estimates and limits.

```tsx
import { XYPlot } from 'vizfootprint/ui/compose';

const rows = [
  { id: 'a', minute: 0, estimate: 50, low: 15, high: 90 },
  { id: 'b', minute: 1, estimate: 60, low: 30, high: 70 },
  { id: 'c', minute: 2, estimate: 55, low: 20, high: 75 },
];

const chart = <XYPlot id="latency" title="Latency" data={rows} keyField="id"
  width={520} height={240} x="minute" y="estimate" unit="ms"
  domain={{ y: [0, 100] }}
  ribbon={{ low: 'low', high: 'high', label: '95% interval' }}
  guide={{ label: 'Target', value: 60 }}
  onHit={hit => console.log(hit.kind, hit.keys)} />;
```

Allow at least 180 by 126 pixels. Use distinct string or finite numeric
keys and strictly increasing x values. Each row needs finite numeric x, y,
low and high, with `low <= y <= high`. An absent key, invalid measurement
or value outside a supplied domain counts as one omission and breaks both
paths. An isolated sample keeps its marker and a vertical interval. A
zero-width interval has no interior. Automatic scales include all visible
intervals and the guide.

Pass `selectedKey` and `onSelect` to let a click, Enter or Space toggle a
point by its original key. `onHit` can inspect one point, a segment or a
ribbon piece. The latter two return both endpoint keys unless only one
sample is present. They never select an endpoint for the caller. Use
`glyph={({ selected }) => <rect x={-4} y={-4} width={8} height={8} />}`
to supply a centered SVG marker. The plot supplies its controls and name.

For programmatic tests of the stroke and fill, pass
`edges={{ createIndex: createGeometryIndex, bind: saveQuery }}` and import
`createGeometryIndex` from `vizfootprint/interaction`. The callback receives
a query taking `{x, y}` in SVG units. It returns every touching edge in
drawing order. Points and custom glyphs use native SVG events. On cleanup
the callback receives null and old queries return an empty list.

A [dashboard context](../../chartContext/README.md) receives one chart
at `id`. Its shape revision changes when an inner bound moves, even with
fixed axes. With values allowed and a separate `screen={agent.marks}`
grant, each mounted point contributes one estimate with its labeled
interval. Metadata-only context withholds domains, details and mark
access. Keys stay local to host interaction.
