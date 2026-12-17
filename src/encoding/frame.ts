// Implementation and design notes in frame/README.md.
export type { ResolvedDomain } from './domains.js';
export { scaleKindOf } from './frame/types.js';
export type { ChannelValues, FrameLayer, UnfoldedDomain, ResolvedChannel } from './frame/types.js';
export {
  ZERO_ANCHORED_KINDS,
  zeroAnchorsChannel,
  mayTakeFirstScale,
  firstScaleTakenRefusal,
  drawsZeroGuide,
} from './frame/marks.js';
export {
  needsANumberRefusal,
  COUNT_MARKS,
  boundsFitACount,
  countBoundsRefusal,
  histogramCountLogRefusal,
  countOffAxisRefusal,
  logOnExtentRefusal,
  zeroGuideKindRefusal,
  noZeroOnALogAxis,
  zeroOnAxis,
} from './frame/limits.js';
export {
  drawsIntervalBrush,
  intervalGestureRefusal,
  intervalAddresses,
  unaddressableIntervalRefusal,
  valueAddresses,
  unaddressableClause,
  unaddressableValueRefusal,
} from './frame/gestures.js';
export type { AddressedClauseKind } from './frame/gestures.js';
export { FRAME_LAYER_LINT, resolutionFor, zeroPolicyFor, frameScaleOf, frameLint } from './frame/policy.js';
export type { EffectiveResolution, FrameNote } from './frame/policy.js';
export { frameDomains } from './frame/domains.js';
