# Interactive maps

Import `GeoMap` from `vizfootprint/ui/geo` for session navigation, projected layers and area filters. The plain `vizfootprint/ui/map` entry stays independent. Use the shared stylesheet and put the map under a `vzf` ancestor.

```tsx
import { lazy, Suspense } from 'react';
import type { MapScene } from 'vizfootprint/ui/geo';
import 'vizfootprint/ui/styles.css';

const MapView = lazy(async () => ({
  default: (await import('vizfootprint/ui/geo')).GeoMap,
}));

export function MapPanel({ scene }: { scene: MapScene }) {
  return <div className="vzf">
    <Suspense fallback={<p>Loading map…</p>}>
      <MapView {...scene} />
    </Suspense>
  </div>;
}
```

Supply a refreshed user session `view`, its registered `viewId`, the table's `regionField`, a GeoJSON Polygon or MultiPolygon collection in `geo`, and `data` containing one `{ region, value }` per key. Use immutable boundaries. Counts are the default. Use `valueKind="metric"` for nonnegative measurements where zero is a measured value. A repeated measurement is ambiguous. Unmatched values cannot stretch the colour scale. Use [regional counts](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.1/src/data/regions/README.md) to aggregate before rendering.

## Choose a frame

The default projection fits a regional longitude/latitude map with north up. Choose `projection="mercator"` away from the poles or `projection="equal-area"` for a cylindrical equal-area view. Split polygons at the antimeridian first. For preprojected coordinates such as Albers with insets, use `coordinates="planar"` and omit projection. Planar y grows downwards. An adapter can supply `{id, project, invert?, axisAligned?}`. Give changed parameters a new ID. Densify curved outlines before passing them in. The renderer joins the projected vertices with straight lines.

```tsx
<GeoMap {...scene} layers={frame => {
  const [x, y] = frame.project([55.3, 25.2]);
  return <circle cx={x} cy={y} r={4} pointerEvents="none" />;
}} />
```

Pass a decorative overlay through `layers`. The library clips it to the plot. A separately measured layer needs its own view identity, grants and description. Use [prepareGeoFrame](frame/fit.ts) to share the same camera and hit geometry with a custom view. Only enable box and area drawing on an invertible, axis-aligned projection.

## Move, select or filter

- Drag, pinch or use the navigation buttons. At its full view a map has nowhere to move, so one finger scrolls the page and two zoom the map. Zoomed in, one finger moves it. A changed final camera writes one user layout note. An in-progress movement writes nothing. Back and Forward replay it. A replaced boundary or projection invalidates an older camera and shows a notice.
- Click or press Enter on a region to select it. Shift-click toggles membership. Zoom to selection moves the camera. These gestures keep the existing session links.
- [Draw or type](draw/README.md) a box, lasso, radius or viewport. Confirmation sends an explicit request to the authorized handler. [Spatial execution](spatial/README.md) can produce a bounded key selection or use the host's own query. A viewport alone never changes the counted population.
- [Rendering budgets](budget/README.md) apply before projection. A large source table and a detailed boundary are different costs. The host can opt into its own renderer for expensive geometry.

The built-in region description tracks visible regions, clipped count, selection, projection and zoom. During a drag the chart withholds moving pointer targets. Once committed, refresh the screen tool before pointing again. Advance the optional `sourceRevision` on a source or permission change outside the session to discard unfinished gestures and brush drafts. Recheck permissions at execution and discard results for obsolete sources or cursors.
