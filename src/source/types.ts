// Implementation and design notes in types/README.md.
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
