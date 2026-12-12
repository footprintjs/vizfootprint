/**
 * vizfootprint-ui — the designed, reusable component library for vizfootprint.
 *
 * Layered, each module consumable alone:
 *   • theme/    — the typed design tokens, the shipped themes and `<VizTheme>`
 *                 (CSS variables on the outermost theme root).
 *   • adapter/  — `createSessionView`, the framework-light store every
 *                 component reads (over a live session OR a polled endpoint).
 *   • contract/ — the versioned, framework-agnostic RENDERER CONTRACT:
 *                 mount handshake + capabilities, RenderState with the
 *                 clause-addressable selection, the four outbound verbs,
 *                 `bindRenderer` guards, reference renderers, conformance kit.
 *   • primitives/ — the chart-building tier the first-party charts are BUILT
 *                 FROM (`<ChartFrame>`, scales, `<AxisLabel>`, the brush +
 *                 point-select gestures, selection consumption) — compose a
 *                 chart from these and it is born contract-conformant.
 *   • layout/   — `<VizCockpit>` shell + `<VizModal>` + `<VizPanel>`/`<VizCard>`.
 *   • charts/   — `<VizScatter>`, `<VizBar>`, `<VizLine>`, `<VizMap>`,
 *                 `<VizHistogram>`, `<EncodingPicker>` (axis affordance).
 *   • time/     — `<TimeTravelBar>` (seek left, what applies now right) + `<BranchMap>`.
 *   • branches/ — `<BranchPill>`, `<PathsModal>`, `<CompareModal>`, `<ForkToast>`
 *                 (the NAMED-paths family over the adapter's BR-1 actions).
 *   • panels/   — `<CommitLog>`, `<FdrLedger>`, `<GapsPanel>`, `<ReadinessPanel>`.
 *   • sheet/    — `<Sheet>`, a read-only virtualized grid over a data
 *                 session, with its `SheetData` port and two adapters.
 *   • workbook/ — `<Workbook>`, the data layer's two tabs (Sources, Sheet).
 *   • onScreen/ — `seenAt(element, point)`: can an element be seen there
 *                 (the page's question, beside the charts' locate port).
 *
 * The stylesheet ships separately: `import 'vizfootprint-ui/styles.css'`.
 */

export * from './theme/index.js';
export * from './adapter/index.js';
export * from './contract/index.js';
export * from './primitives/index.js';
export * from './layout/index.js';
export * from './charts/index.js';
export * from './facets/index.js';
export * from './time/index.js';
export * from './branches/index.js';
export * from './panels/index.js';
export * from './sources/index.js';
export * from './notes/index.js';
// words linked to the charts both ways, through the one hover owner: the dashboard's one hover, the rows a cited saved selection holds, one text's voice
export * from './linkedPhrases/index.js';
// the Sheet's PUBLIC surface: the renderer, the two adapters, the cache the
// grid composes, and the port's types. The pure helpers stay in
// `./sheet/index.js` for a host that builds its own renderer over the port.
export { Sheet } from './sheet/Sheet.js';
export type { SheetProps } from './sheet/Sheet.js';
// the ONE sentence for a clause that reached a surface and filtered nothing
// (`ReachingClause.narrowed`, quoted): the Sheet is its one caller inside the
// package, and a host drawing its own surface over the same reaching answer
// composes the same words rather than paraphrasing the library's reason
export { narrowedSaid, travelledSaid } from './sheet/Sheet.js';
// a sheet's ARRANGEMENT is an act: the host lands one prop at a time and reads
// each back at the cursor (`sort`, `hidden`, `order`, `frozen`)
export { arrangeColumns, sheetFrozenOf, sheetHiddenOf, sheetLayoutViewId, sheetOrderOf, sheetSortOf } from './sheet/arrangement.js';
export type { SheetArrangementProp, SheetArrangementValues } from './sheet/arrangement.js';
export { AddColumn } from './sheet/AddColumn.js';
export type { AddColumnOutcome, AddColumnProps } from './sheet/AddColumn.js';
export { AddAggregate } from './sheet/AddAggregate.js';
export type { AddAggregateOutcome, AddAggregateProps } from './sheet/AddAggregate.js';
// copy and export are READS: no act, no commit — the files carry their address instead
export { ExportRows } from './sheet/ExportRows.js';
export type { ExportFile, ExportRowsProps } from './sheet/ExportRows.js';
export { sessionSheetData } from './sheet/sessionSheetData.js';
export type { SessionSheetOptions, SheetSessionLike } from './sheet/sessionSheetData.js';
export { httpSheetData, NO_FIND_DOOR } from './sheet/httpSheetData.js';
export type { FetchLike, HttpSheetOptions } from './sheet/httpSheetData.js';
export { createBlockCache } from './sheet/blockCache.js';
export type { BlockCache, BlockCacheOptions, BlockKeyParts, RangeFetch } from './sheet/blockCache.js';
export type { SheetCapabilities, SheetColumn, SheetData, SheetFindAnswer, SheetFindRequest, SheetRefusal, SheetWindow, SheetWindowRequest } from './sheet/types.js';
export * from './workbook/index.js';
// "can it be seen there?" — one DOM function of (element, point), the page's question beside the charts' locate port
export * from './onScreen/index.js';

// Single-chart SVG and PNG export and readback of host-supplied provenance.
export { bindChartExport, exportView, readViewExport } from './export/index.js';
export type { ChartExportRecord, ChartPngRecord, ChartProvenance, ChartExportFrame, ChartPaint, ChartExportOptions, ChartPngExportOptions, ExportRenderer } from './export/index.js';
export * from './chartContext/index.js';
