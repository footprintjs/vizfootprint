/**
 * The data-source layer (layer 1): where a table's rows COME FROM, stated as
 * three independent tags a def carries — what shape the bytes are (`format`),
 * how they travel (`via`), where they live (`at`) — and ONE small port a
 * carrier implements. No clause ever reaches a source: the query port
 * (`DataProvider`) stays on top, unchanged. See ./README.md.
 *
 * …and the same three tags on a RESOURCE, which is a declared source that is
 * NOT a table (a structure file, a geometry, a font): it lands as bytes, it
 * carries a version, and it is never rows — the second half of this file
 * (`RESOURCE_FORMATS` onward) is that shape, carried by these same carriers
 * with the decode step skipped.
 */
export {
  SOURCE_FORMATS, type SourceFormat, SOURCE_VIAS, type SourceVia, SOURCE_ARRIVALS,
  type SourceArrival, type SourceDecl, type SourceCapabilities, type SnapshotOptions,
  type SourceUnchanged, isUnchanged, type SourceSnapshot, type SourceHandle,
  type SourceAdapter, type SourceInfo,
} from './types/source.js';
export {
  RESOURCE_FORMATS, type ResourceFormat, type ResourceDecl, type ResourceSnapshot,
  type ResourceHandle, type ResourceFoldOptions, type ResourceFoldResult,
  type ResourceSnapshotOptions, type ResourceInfo,
} from './types/resource.js';
export {
  SOURCE_REFUSALS, type SourceRefusalReason, CAPABILITY_REFUSALS, SourceRefusal,
  ResourceRefusal, isSourceRefusal, isResourceRefusal, type SourceRejection,
} from './types/refusal.js';
