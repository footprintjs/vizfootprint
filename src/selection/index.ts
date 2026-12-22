/**
 * vizfootprint/selection — the selection PORT: our clause, our source
 * identity, the built-in engine-free port, and the chart emission contract.
 *
 * Why a door of its own (PACKAGING.md, Law 3): everything here is dependency-
 * free. The Mosaic ENGINE lives behind `vizfootprint/mosaic`, the adapter door
 * and the only importer of the optional `@uwdata/*` peers — a consumer that
 * only ever needs a clause type or the built-in port must never load them.
 */
export { builtinSelection } from './builtinSelection.js';
export { brushRelease, withinTap, type BrushRelease } from './brushRelease.js';
export { RegisteredSource, SelectionPortError, SourceRegistry, SourceRegistryError, isRejection, reject } from './types.js';
export type {
  ActorMeta,
  CauseClause,
  CauseClauseKind,
  CauseClauseSpec,
  CauseMetadata,
  NativeSelection,
  SelectionCapabilities,
  SelectionEngine,
  SelectionListener,
  SelectionOperation,
  SelectionPort,
  SelectionRejection,
  SelectionRejectionReason,
} from './types.js';
export { causeClauseFromEmission, causeClauseSpecFromEmission } from './emission.js';
export type {
  CellEncoding,
  ChartEmission,
  ChartEncoding,
  // protocol 1.3: the walk's encoding, and the narrower emission the pure
  // translator takes — exported in the SAME change as the kind, so a consumer
  // the compiler turns away has the type it must narrow to in the same barrel
  ClauseEmission,
  EmissionContext,
  IntervalEncoding,
  MatchEncoding,
  NeighbourhoodEncoding,
  PointEncoding,
} from './emission.js';
export { markPicking } from './picking/index.js';
export { picker, pickInside, pickMethod } from './picking/pick.js';
export { bindRowKey, pickField, emitPick, outlineIds, pickOrigin, pickQuantity } from './picking/emission.js';
export { validateNearby } from './picking/options.js';
export { pressTracker, type PickPress, type PressOptions } from './picking/press.js';
export { pickKeys, type PickKey, type PickKeyState, type PickKeyAction } from './picking/keys.js';
export { pickRegion, tracePick } from './picking/region.js';
export { createPickPreview } from './picking/preview.js';
export { matchEmission, type PickTarget } from './picking/emission.js';
export { clickEmission, pointEmission, sameValue, toggleInSetEmission } from './picking/pressed.js';
export type { MarkPickerOptions, NearbyMark, NearbyPick, PickMode, PickRegion } from './picking/types.js';
