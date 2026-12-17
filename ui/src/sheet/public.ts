// the Sheet's PUBLIC surface: the renderer, the two adapters, the cache the
// grid composes, and the port's types. The pure helpers stay in
// `./sheet/index.js` for a host that builds its own renderer over the port.
export { Sheet } from './Sheet.js';
export type { SheetProps } from './Sheet.js';
// the ONE sentence for a clause that reached a surface and filtered nothing
// (`ReachingClause.narrowed`, quoted): the Sheet is its one caller inside the
// package, and a host drawing its own surface over the same reaching answer
// composes the same words rather than paraphrasing the library's reason
export { narrowedSaid, travelledSaid } from './Sheet.js';
// a sheet's ARRANGEMENT is an act: the host lands one prop at a time and reads
// each back at the cursor (`sort`, `hidden`, `order`, `frozen`)
export { arrangeColumns, sheetFrozenOf, sheetHiddenOf, sheetLayoutViewId, sheetOrderOf, sheetSortOf } from './arrangement.js';
export type { SheetArrangementProp, SheetArrangementValues } from './arrangement.js';
export { AddColumn } from './AddColumn.js';
export type { AddColumnOutcome, AddColumnProps } from './AddColumn.js';
export { AddAggregate } from './AddAggregate.js';
export type { AddAggregateOutcome, AddAggregateProps } from './AddAggregate.js';
// copy and export are READS: no act, no commit — the files carry their address instead
export { ExportRows } from './ExportRows.js';
export type { ExportFile, ExportRowsProps } from './ExportRows.js';
export { sessionSheetData } from './sessionSheetData.js';
export type { SessionSheetOptions, SheetSessionLike } from './sessionSheetData.js';
export { httpSheetData, NO_FIND_DOOR } from './httpSheetData.js';
export type { FetchLike, HttpSheetOptions } from './httpSheetData.js';
export { createBlockCache } from './blockCache.js';
export type { BlockCache, BlockCacheOptions, BlockKeyParts, RangeFetch } from './blockCache.js';
export type { SheetCapabilities, SheetColumn, SheetData, SheetFindAnswer, SheetFindRequest, SheetRefusal, SheetWindow, SheetWindowRequest } from './types.js';
