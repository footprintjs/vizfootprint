# Choosing how to draw a map

[GeoMap](../GeoMap.tsx) checks the complete set of boundaries before it projects or draws them. By default it allows 4,096 features and 65,000 input positions in SVG. These are configurable limits. [The local benchmark](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/bench/geo/README.md) measures the effect of changing each independently.

```tsx
import { GeoMap, type GeoMapProps, type MapScene } from 'vizfootprint/ui/geo';

const budget = { maxFeatures: 500, maxVertices: 20_000 };

export function DistrictMap({ scene, renderLarge }: {
  scene: MapScene;
  renderLarge?: GeoMapProps['renderLarge'];
}) {
  return <GeoMap {...scene} budget={budget} renderLarge={renderLarge} />;
}
```

Within both limits, the built-in SVG renderer draws the map. If either limit is exceeded, the optional `renderLarge(scene, overflow)` callback receives the complete scene and the first exceeded limit. Without that callback, the map displays a status message and draws no partial result. The host can mount its own tile or GPU component in the callback. It owns data access, drawing, interactions, accessible descriptions and any network requests.

The pure [boundaryRoute](index.ts) helper returns `svg`, `host` or `refuse`. It checks feature count first, then sums ring lengths across islands and holes, counting the closing position. It reads no coordinates and stops at the first excess ring. The reported `atLeast` is a lower bound. Limits must be nonnegative safe integers. Empty polygons and empty rings are rejected if reached during this check. Projection and coordinate validation happen separately.

Keep geometry and limits immutable. A resize, pan or zoom changes the viewport independently of this decision. Zooming into an expensive collection still requires an explicit renderer for the whole scene. Filtering millions of records down to a few regions is a separate [data operation](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/src/data/regions/count.ts). The budget helper never changes a selection or opens a data connection.
