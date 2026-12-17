# Filter a map by geometry

Use `compileSpatialFilter` from `vizfootprint/ui/geo` to take an immutable
snapshot of one explicit request. A pan or zoom alone leaves the filter
unchanged. The [drawing controls](../draw/README.md) send the same request
as a keyboard entry. The executor checks each named layer against its
current permissions, source revision and coordinate system.

- `intersects` accepts any overlap, including a single boundary touch. A
  route can cross a box even when both endpoints are outside it.
- `contained` requires the entire feature, including every island or bend,
  inside or on the boundary. A segment can leave a concave lasso between
  two vertices that both lie inside.
- Use source coordinates for every geometry. Supply a GeoJSON-shaped
  Point, LineString, Polygon or MultiPolygon. The first polygon ring is
  the exterior. Holes must be disjoint and strictly inside, in either
  winding. Hole interiors are empty and their edges count. Supply islands
  as separate polygon parts of a single feature.
- For a box or viewport, `bounds` is `[minX, minY, maxX, maxY]` with
  positive width and height. A lasso is a simple ring in drawing order.
  Either omit the closing point or repeat the first point once. A radius
  needs a center, a positive distance and the matching unit.

## Coordinates and limits

For `planar` use a single flat coordinate system and `unit: 'planar'`
for radii. Absolute coordinates and radii are limited to one billion
source units. For `lonlat` use longitude then latitude in degrees, within
±180 and ±90 respectively. Edges are straight in these source coordinates.
Split at the antimeridian before querying. Each box, route or ring can
span up to 180° longitude. A geographic radius uses `unit: 'km'` and
measures the short arc on a sphere of radius 6,371.0088 km. This accepts
points across the seam and refuses routes and polygons. Its maximum is
half the circumference.

Use one to 32 distinct layer IDs up to 128 characters each. The lasso
accepts up to 128 input positions. Each feature can have up to 512 total
positions, including any repeated closing points. When compilation
succeeds, `filter.test(geometry)` returns `{ ok: true, matches }` for
supported geometry. A refusal has `ok: false` and a reason. Stop the
query or disclose incomplete coverage on refusal. Avoid counting
regions as individual sites when only regional totals are available.

## Send one local selection

`spatialKeySelection` takes one complete, authorized layer in the same
coordinates as the request. Each record supplies its original typed key
and geometry. Give the dashboard a link such as
`{ source: 'routes', kind: 'match', target: 'bars', response: 'filter' }`.
The host checks the session outcome before reporting that a filter landed.

```ts
import { spatialKeySelection, type SpatialRequest, type SpatialKeyLayer } from 'vizfootprint/ui/geo';
import type { SessionView } from 'vizfootprint/ui';

export async function selectRoutes(view: SessionView, request: SpatialRequest,
  records: SpatialKeyLayer['records']) {
  const result = spatialKeySelection(request, {
    id: 'routes', field: 'routeId', complete: true, records,
  });
  if (!result.ok) return result;
  return view.emit('routes', result.emission);
}
```

The local helper accepts at most 8,192 records and 8,192 total positions.
The key column name and each key spelling must be nonblank and at most
256 characters. Keys are text or numbers accepted by `rowIdText`.
Duplicate row identities, including `1` and `'1'`, make the layer ambiguous.
Invalid, incomplete and oversized layers return no emission. With zero
hits the reason is `no-matches`. Leave the prior selection in place and
show that outcome. Clearing is a separate action. Use a host query for
larger sources and count each original record once across tile fragments.

## Choose where the query runs

`executeSpatialFilter(request, options)` validates the request before
calling one `SpatialAdapter<T>.filter(request, signal)`. The adapter
receives an immutable copy and returns the application's chosen result
type. A server can return an opaque query handle. Only an explicit,
authorized action should change the board.

Use `stats.rowCountEstimate` for a reliable upper bound on the authorized
records. A memory adapter needs a known bound of at most 8,192 records,
even if explicitly requested. For lines and polygons, lower
`thresholds.maxMemoryRows` to the number of rows whose combined vertex
count fits 8,192 positions, or omit that adapter. For example, a verified
upper bound of 32 positions per row permits 256 rows. The local helper
always checks the actual total.

Automatic choice follows the shared memory, WASM and server budgets.
An unavailable adapter may promote the request. If no eligible adapter
exists the promise rejects. A denial, cancellation or incomplete reply
never causes a second query. Hosts own source authorization, physical
cancellation and interpretation of the result.

```ts
import { executeSpatialFilter, spatialKeySelection, type SpatialAdapter,
  type SpatialKeyLayer, type SpatialRequest, type SpatialSelection } from 'vizfootprint/ui/geo';

type Result = SpatialSelection | { handle: string };

export function locateSites(request: SpatialRequest, estimatedRows: number,
  localPoints: () => SpatialKeyLayer, server: SpatialAdapter<Result>, signal?: AbortSignal) {
  return executeSpatialFilter<Result>(request, {
    signal, stats: { rowCountEstimate: estimatedRows },
    adapters: {
      memory: { filter: query => spatialKeySelection(query, localPoints()) },
      server,
    },
  });
}
```
