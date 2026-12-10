# Vertical error bars

Use this layer when a table supplies a lower and an upper bound for each observation. Bind `x` to the observation, `y` to the lower bound and `y2` to the upper bound. This is Vega-Lite’s precomputed interval convention. The layer uses the frame’s shared axes and extends an unrestricted numeric domain to include drawable endpoints.

For example, a table can contain `{ time: 2, mean: 3, low: 0, high: 7 }`. Bind a point layer to `time` and `mean`. Add the following layer to the same view’s definition and pass its adapter to the renderer.

```ts
import { defaultLayerAdapters, errorBarLayer, layeredRenderer } from 'vizfootprint-ui';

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
