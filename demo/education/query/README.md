# Institution directory

This is a server-side reader of the dashboard’s [bundled listings](../geo/institutions.mjs).
It opens one VizFootprint dashboard, with a separate session per lookup to keep
concurrent requests independent. Use the default DuckDB-WASM engine on Node 22
or 24 with the repository dependencies installed. Close it on shutdown.

```js
import { openDirectory } from './directory.mjs';

const directory = await openDirectory();
try {
  const all = await directory.list();
  const unknown = await directory.list('Not specified');
  const records = await directory.details('Dubai');
  console.log(directory.engine, all.length, unknown.length, records.length);
} finally {
  await directory.close();
}
```

Both calls use the order in the published filters. Each `list()` row has
`name` and `area`. Each `details()` row adds the four [popup fields](../geo/records.mjs)
`region`, `arabic`, `address` and `branches`, preserving `null` for unavailable
text. Missing branch information leaves the number of branches unknown.
Omit the argument to read all listings. Filters use the full ministry labels, including
`Ras Al Khaimah`, `Umm Al Quwain` and `Not specified`. Short chart labels
must be [resolved](../geo/picture.mjs) before querying. A town in a name
does not establish the location.

An unknown or blank area rejects with `RangeError`. Refused, incomplete
or closed reads throw. If Viz reports a fallback from DuckDB to memory,
opening fails so the host can report the unavailable engine. To choose
memory explicitly, call `openDirectory('memory')`.

From the repository root, run `npm test -- demo/education/query/directory.test.mjs`
to compare every row and each area with the bundled source on both engines.
