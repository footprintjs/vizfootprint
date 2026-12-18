# Count distinct records by region

Pass one source version, a host-issued selection reference, and the fields that identify a record and its region. Choose the data source before reading any records. The [interactive map](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/ui/src/geo/README.md) accepts the returned `data` directly.

```ts
import { countRegions, memoryRegionAdapter } from 'vizfootprint/data';

const rows = [
  { id: 'a', district: 'East' },
  { id: 'a', district: 'East' },
  { id: 'b', district: null },
];
const query = {
  source: { id: 'directory', version: 'v1' }, selectionRef: 'all',
  key: 'id', field: 'district',
};
const result = await countRegions(query, {
  stats: { rowCountEstimate: rows.length },
  adapters: { memory: memoryRegionAdapter(query, () => rows) },
});
// result.total === 2, result.unlocated === 1, result.data[0].value === 1
```

IDs and region names are nonblank text. Null means no location. Repeated IDs count once, including tile overlaps. A conflicting region for the same ID stops the query. Report unlocated records separately. The bounded reply carries at most 4,096 region groups. Partial, oversized or inconsistent replies are rejected.

## Route by size

`executeBySize` underlies region counts, measures and spatial filters. The automatic path reads `stats.rowCountEstimate` and `stats.byteSizeEstimate` against the [shared thresholds](../chooseEngine.ts). The larger requirement wins. An absent eligible adapter can promote a request to a larger engine. A refusal, cancellation or failed read ends the request.

| Adapter | What the host supplies |
| --- | --- |
| memory | A lazy reader over a complete authorized set. The default scan limit is 300,000 input rows, including repeats. |
| wasm | For example, `sqlRegionAdapter(connection, query, 'visible_sites')` over DuckDB-WASM. |
| server | A `RegionAdapter` returning the authorized count reply, or the same SQL adapter on a host with a supported connection. |

The default memory cutoff uses row count. Both byte thresholds and the WASM row ceiling default to infinity. Set all four thresholds for your workload to bound browser memory. With no usable estimate, automatic routing requires a server. An explicit `engine` pins a single adapter. See the [benchmark](https://github.com/footprintjs/vizfootprint/blob/v11.0.0-beta.0/bench/geo/README.md) for reproducible measurements.

The app binds each adapter to a permitted source, version and subset. A selection reference is a lookup key, never permission. Bind SQL to a host-chosen relation with binary text equality. Do not pass a table name from a model. Use a fresh signal for each request and abort when access or the selection changes. Adapters own their underlying I/O and must enforce permissions when returning the result. The library opens no network connections on its own.
