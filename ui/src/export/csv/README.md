# Export the points drawn by a scatter chart

The host enrolls CSV when it supplies a coherent authorized frame to a single stock scatter renderer. The host obtains the table name and version alongside the rows it gives the renderer. The same version must appear in the frame’s host-supplied provenance. Bind the grant to the recipient, the view and commit, both fields, every row in that projection, its source edition and the accompanying provenance and warnings. Return a fresh symbol whenever the recipient or their permissions change, including after a revoke and regrant.

```ts
if (!returnedWindow.ok || returnedWindow.version === null) throw new Error('Rows need a known edition.');
const paint = view.updateForExport({
  state: projectedScatterState,
  provenance: { viewId, revision, overview },
  csv: { table: 'samples', version: returnedWindow.version, grant: grantUsedForRowRead, currentGrant: currentRowsGrant },
});
const file = exportView(view, { format: 'csv', paint });
const { record, table, body } = readChartCsv(file);
```

Capture `grantUsedForRowRead` when the host authorizes the window read, before waiting for its rows. A replacement receiver with a valid grant of its own cannot enroll that outstanding projection. Here `currentRowsGrant()` is a synchronous host check returning the current symbol, or `undefined` while access is withheld. The reader can use `readCSVRecords(body)` from `vizfootprint/data` to read the CSV in column order, including duplicate column titles. The first two lines of the complete file identify its format and carry the host-attributed record, including the edition, commit, UTC export time and warnings. `readViewExport(file)` also reads the provenance.

CSV writes the two displayed axis titles and one numeric pair per drawn observation, in paint order. The renderer accepts a completed, ungrouped scatter with no point-label field, active viewport or explicit axis bounds. A genuine zero is a value. Both source coordinates of each plotted point must be numbers. A date drawn at its epoch on a folded temporal axis, or a nonnumeric cell drawn as zero, makes the CSV projection unavailable. Unplaceable points contribute no row. A complete empty plot yields its header. The existing row-export ceiling applies to the whole projection.

The binding checks the grant when enrolling the frame, when taking the committed rows and again before returning the file. The host supplies and authorizes the source edition, and owns any subsequent download or transport handoff. To export a new edition, get its rows and version together and paint a new frame. The session sheet export remains available through `exportFromSession` with its separate window receipt.

Start with `access.ts` for admission and `file.ts` for the two comment lines and body. The committed scatter reports its coordinates through the private renderer contract.
