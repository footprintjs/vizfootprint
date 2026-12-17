# Vertical error bars

Use this layer when a table supplies a lower and an upper bound for each observation. Bind `x` to the observation, `y` to the lower bound and `y2` to the upper bound. This is Vega-Lite’s precomputed interval convention. The layer uses the frame’s shared axes and extends an unrestricted numeric domain to include drawable endpoints.

For example, a table can contain `{ time: 2, mean: 3, low: 0, high: 7 }`. Bind a point layer to `time` and `mean`. Add the following layer to the same view’s definition and pass its adapter to the renderer.

```ts
import { defaultLayerAdapters, errorBarLayer, layeredRenderer } from 'vizfootprint/ui';

const range = {
  layerId: 'range', table: 'samples', chartKind: 'errorbar',
  channels: ['x', 'y', 'y2'], initial: { x: 'time', y: 'low', y2: 'high' },
};
const renderer = layeredRenderer({
  layers: { measure: { kind: 'point' }, range: { kind: 'errorbar' } },
  adapters: [...defaultLayerAdapters, errorBarLayer],
});
```

Each drawn bar has an accessible name with its x value and both endpoints. Equal endpoints draw one visible tick. The frame reports omitted rows for missing or invalid coordinates, reversed bounds, or values the axes cannot place. The bounds must be finite numbers in the same unit as the shared y axis. The host supplies any statistical interpretation of the interval.

## Descriptions and measurements

When bound to a dashboard context, the adapter reports painted and omitted counts
at the layer address. With values enabled, `details` contains `layer: 'errorbar'`
and up to five painted intervals in drawing order, beginning with `x1`, `low1`
and `high1`. A longer series is marked `partial`. A change outside this preview
can leave the description unchanged. Advance the host revision on source changes.
Use a fresh authorized measurement read before quoting a value.

For descriptions alone, use `errorBarLayer` and grant the layer address in the
assistant’s `describeOnly` list. To allow measurement and pointing, register
that same address in `charts` instead, with the y unit and x field. Replace
`errorBarLayer` in the adapter list with the result of this function.

```ts
import { createErrorBarsAdapter, layerAddress } from 'vizfootprint/ui';
import { createVizDashboardAssistant } from 'vizfootprint/ui/pointer';

function measuredRanges(assistant: ReturnType<typeof createVizDashboardAssistant>, viewId: string) {
  const granted = layerAddress(viewId, 'range');
  return createErrorBarsAdapter({
    screen: address => address === granted ? assistant.marks(address) : undefined,
  });
}
```

The screen callback runs at mount. An ungranted layer returns `undefined`.
With `includeValues: false` the adapter skips this callback and withholds
details. Retire or suspend a grant when access changes. The screen reader
distinguishes lower and upper bounds even when they coincide. It refuses
ambiguous labels and more than 512 endpoints. The normal per-read limits
of 24 marks and 4,096 bytes still apply. Use paging for larger reads or narrow
the source. Unmount detaches the reader.
