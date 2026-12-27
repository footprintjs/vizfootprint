# Matching measurements to regions

Give [VizMap](../VizMap.tsx) or [mapRenderer](../../contract/renderers.tsx) one feature and one nonnegative observation per region key. Use a GeoJSON MultiPolygon for islands. Its parts share one selection, label and measurement.

```tsx
<VizMap geo={boundaries} nameProperty="code" regionField="district"
  valueKind="metric" valueLabel="days" data={[{ region: 'A', value: 0 }]} />
```

With this input, A shows **0 days** in the first color step. B, if present in the boundaries, shows **no measurement**. The default `valueKind="count"` uses neutral fill for both a zero count and an absent count. The screen reader for measurements can still report a supplied zero.

[The join](join.ts) computes the color range from matched rows before camera clipping, so panning keeps the colors comparable. A missing key, invalid observation, absent boundary or unmatched row cannot set the maximum. An unnamed feature keeps its original one-based name, for example `region 2`.

When the region column holds numbers, `true`/`false` or dates, give the key as `cell` beside its name: `{ region: '7', cell: 7, value: 3 }`. [A press](press.ts) sends `cell`, so the recorded act finds the region's rows. Without `cell` it sends the name. `mapRenderer` fills it in from the rows. A region with no row on such a map cannot be selected, because its name does not say which value the column holds, and the chart says so. The same goes for a region whose rows hold both `7` and `"7"`. When every row was filtered away, the selected keys say what kind the column holds, and with nothing selected the name is sent. A selected region can always be pressed again to release it.

Repeated feature keys are omitted. A repeated measurement leaves its outline neutral and labelled as a duplicate. Either conflict makes the measurement request return `ambiguous` until the caller supplies unique keys. [The rendering tests](https://github.com/footprintjs/vizfootprint/blob/v11.10.0/ui/src/charts/regions/regions.test.tsx) check the legend, accessibility text, live context and committed measurements together.
