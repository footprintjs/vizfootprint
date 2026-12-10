# Export one chart as SVG

Call `exportView` from `vizfootprint-ui` after the host finishes painting a single stock SVG chart. Supply the mount, the authorized overview used for **that paint**, its dashboard revision and the view ID. Keep that snapshot with the rendered view, including during replay or an asynchronous refresh. The host owns this association. The writer checks that the view belongs to the snapshot and reads the mounted marks synchronously.

```ts
import { exportView, readViewExport } from 'vizfootprint-ui';

const svg = exportView(
  { element: chartMount, viewId, revision: dashboard.revision, overview: paintedOverview },
  { format: 'svg' },
);
const file = new Blob([svg], { type: 'image/svg+xml' });
const { commit, sources, warnings } = readViewExport(await file.text());
```

The SVG holds the plot in its own viewport. Its metadata records the view, dashboard revision, commit (null at the root), versions of the sources and resources in the supplied overview, UTC export time and warning text. A table with no declared source has no source-version entry. During replay those versions describe the data available to the paint. The overview's unjudged counts retain their reasons. Treat this file as a disclosure of everything the host supplied.

Stock margin notices, date-order and legend warnings, and frame warning entries appear once beneath the plot. The saved record carries the same words and retains each contributing layer. Static mark titles and partial-hover marks travel with the drawing. Pass any additional host-rendered disclosure outside the mount in `warnings`, using its displayed words. Set `caption: false` to hide the provenance line. The metadata and warning list still travel in the file. Exporting and reading are observations and create no session act.

This slice accepts one mounted SVG plot made from static shapes, text and local definitions. Use a mount dedicated to that chart and its warnings. It copies computed chart paint into the drawing, uses the available local fonts and refuses unsupported elements or unresolved paint references. Opening the file requires no chart stylesheet, external image or network font. A standalone file can be printed by its host. This follows the standalone SVG convention used by the Highcharts exporting module and Vega's `toSVG`.

Start with `index.ts` for the writer, `staticSvg.ts` and `appearance.ts` for the drawing, and `footer.ts` for layout. `provenance.ts` owns the export record. `read.ts` reads a saved SVG without mounting it. Sheet-row CSV/TSV export remains available through `exportRows`.
