# Export one stock chart as SVG or PNG

Bind the stock renderer to a dedicated mount with `bindChartExport` from `vizfootprint/ui`. For each exportable update, the host supplies the authorized drawing state and its matching provenance together. The renderer issues a handle after that update commits a supported drawing. Use the handle with the same bound view to save the file.

```ts
import { bindChartExport, exportView, readViewExport, scatterRenderer } from 'vizfootprint/ui';

const result = bindChartExport(scatterRenderer, chartMount, { viewId, callbacks });
if (!result.ok) throw new Error(result.gap.detail);
const view = result.view;
const paint = view.updateForExport({
  state,
  provenance: { viewId, revision: dashboard.revision, overview: paintedOverview },
});
const svg = exportView(view, { format: 'svg', paint });
const file = new Blob([svg], { type: 'image/svg+xml' });
const { provenanceSource, commit, sources, warnings } = readViewExport(await file.text());
view.unmount();
```

The file identifies the **host** as the provenance source in its metadata, its default visible caption and the reader's `provenanceSource: 'host'` field. The host owns authorization and supplies one coherent frame, including during replay. The renderer checks the bound view ID, waits for that push to commit and captures the marks, computed paint and warnings. These checks establish which paint used the host's supplied provenance. Session attestation would require an additional source of proof.

Call from the imperative host after React has committed, as for an ordinary bound renderer update. Starting any update retires the previous handle, including an identical frame, an ordinary `view.update(state)`, a refused update or a reentrant call. A failed push issues no handle. Unmounting or changing the drawing also prevents export. An already saved SVG remains readable independently.

The metadata holds the dashboard revision, view ID, commit (null at the root), source and resource versions from the overview, UTC export time and warning text. A table with no declared source has no version entry. During replay the versions describe the data available to that paint. If a historical count cannot be judged, its reason appears in the file. Both export and readback create zero session acts.

Stock margin notices, date-order and legend warnings, frame warning entries, and what the path over a network map says of a selection that is not on it appear once beneath the plot. Mark titles, partial-hover marks and warning contributor names travel with it. Supply disclosures painted outside the mount through `provenance.warnings`. Set `caption: false` to hide the provenance line while keeping the metadata and visible warnings.

This entry accepts a single mounted stock SVG plot made from static shapes, text and local definitions. An SVG that holds nothing but notices, as beside a network map that scrolls, is no second plot. An SVG with `data-vzf-part="under"`, the legend of such a map, is a part of the plot: the file shows the whole map with that part under it, at the size of its `viewBox`. It copies computed chart paint and uses the available local fonts. It refuses unsupported elements and unresolved paint references. Hosts can open and print the standalone SVG without a chart stylesheet or network request. Sheet-row CSV/TSV uses the existing `exportRows` entry.

Start at `index.ts` for binding and `binding.ts` for paint lifetime. `file.ts` combines the detached drawing with the record. `staticSvg.ts` and `appearance.ts` copy the plotted marks, `footer.ts` lays out the caption and warnings, and `read.ts` reads the file without mounting it.

## PNG at a stated scale

Use the same bound view and paint handle. PNG rasterizes the complete standalone SVG, including the visible warning list. The caption defaults to visible. Hiding it preserves warnings, the export time and host-attributed provenance. SVG export still returns its string synchronously.

```ts
const png = await exportView(view, { paint, format: 'png', scale: 2, caption: false });
const pixelsRecord = readViewExport(new Uint8Array(await png.arrayBuffer()));
// pixelsRecord.scale is 2; pixelsRecord.warnings contains the disclosed notices.
```

Keep the binding mounted until the promise resolves. If its paint retires during rasterization the promise rejects. The scale must be positive and finite. The output dimensions are the full SVG dimensions times that scale, rounded to the nearest whole pixel. Both sides must fit within 1–16,384 pixels and the total must fit within 16,777,216 pixels. The reader opens the saved bytes independently of the renderer. See [PNG encoding and readback](png/README.md).
