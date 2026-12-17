/**
 * THE FRAME — ONE DOMAIN PER SHARED CHANNEL, FOLDED FROM THE LAYERS' OWN VALUES.
 *
 * A view is an ordered stack of LAYERS over ONE FRAME, and the frame owns the
 * scales (Wickham: "scales are common across layers"). The DECLARATION of that
 * lives in the def — `ViewEncodingDecl.frame`, a {@link ChannelResolution} per
 * channel, in which no number can be typed by hand. This file is the FOLD: the
 * one place a resolution becomes an actual domain, so an axis can never
 * disagree with the rows drawn under it.
 *
 * Pure and total. It reads values, never a session, a provider or a clause —
 * WHO chose the rows is the caller's business and the whole meaning of
 * `basis`: the adapter's `frameFor` reads them through the session's row door
 * (a layer's own window for `basis: 'rows'`, the table under nobody's clause
 * for `'table'`) and hands the values here. Two things the caller owes this
 * fold, because it cannot see them:
 *
 *   1. THE SILENCES ARE ALREADY OUT. A state column says a cell is a SILENCE,
 *      not a low number ("unavailable" is not zero), so a cell its governing
 *      state column excludes must never reach a domain. The adapter drops them
 *      before it folds, PER COLUMN — silence belongs to a column and not to the
 *      row (`../data/silence.ts`), so a planet with no radius still lends its
 *      period to the period axis (see `frameFor`).
 *   2. THE BASIS. `'table'` rows and `'rows'` rows are two different reads of
 *      the same door; this fold cannot tell them apart and does not try. It
 *      echoes back the basis it was told, so a renderer knows what it got.
 *
 * An absent cell is skipped one level down, here: `null`, `undefined`, a
 * non-finite number and a value of the wrong shape for the channel's scale
 * contribute nothing. A channel NO layer could fold carries no entry at all —
 * no domain is more honest than an invented `[0, 1]`.
 *
 * First customers: the adapter's frame door (fills `RenderState.frame` at every
 * update), `networkRenderer` (its one px-per-unit frame over nodes + edge
 * endpoints), and the generic frame renderer.
 */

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
