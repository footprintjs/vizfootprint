import type { YTarget } from '../../def/yTarget.js';
import type { ChannelResolution } from '../../def/types.js';
import { cellOf } from '../../data/rowRecord.js';
import { ZERO_ANCHORED_KINDS } from './marks.js';
import type { ColumnType } from '../../data/types.js';
import type { ResolvedDomain } from '../domains.js';

/** Past this many layers on one frame a reader cannot tell the marks apart — a LINT, never a refusal (a legitimate small-multiple of five exists). */
export const FRAME_LAYER_LINT = 4;

/**
 * One channel's resolution with every field FILLED IN — the one owner of the
 * defaults, so nothing downstream defaults anything a second time (the
 * adapter's frame door reads its basis from here too).
 *
 * The Wickham default: a channel the frame does not name is `shared / union /
 * table / merged`, because a stack whose scales disagree is not one picture.
 * `zero` is the exception — it stays absent, because the MARKS decide it and
 * only {@link zeroPolicyFor} can see them.
 */
export type EffectiveResolution =
  | { readonly mode: 'shared'; readonly domain: 'union'; readonly basis: 'table' | 'rows'; readonly guide: 'merged' | 'per-layer'; readonly zero?: boolean; readonly transform?: 'linear' | 'log'; readonly target?: YTarget; readonly zeroGuide?: boolean; readonly bounds?: readonly [number, number] }
  | { readonly mode: 'independent'; readonly guide: 'per-layer'; readonly transform?: 'linear' | 'log'; readonly target?: YTarget; readonly zeroGuide?: boolean };

/** Axis settings carried through both shared and independent resolutions. */
export function axisNature(channel: ChannelResolution) {
  return {
    ...(channel.transform === undefined ? {} : { transform: channel.transform }),
    ...(channel.zeroGuide === undefined ? {} : { zeroGuide: channel.zeroGuide }),
    ...(channel.target === undefined ? {} : { target: channel.target }),
  };
}

export function resolutionFor(channel: string, frame?: Readonly<Record<string, ChannelResolution>>): EffectiveResolution {
  const declared = frame === undefined ? undefined : (cellOf(frame, channel) as ChannelResolution | undefined);
  if (declared === undefined) return { mode: 'shared', domain: 'union', basis: 'table', guide: 'merged' };
  // `transform` and `zeroGuide` are the AXIS's own nature and ride on BOTH modes; like `zero` they stay
  // absent where they were not declared, because 'linear' is what every scale already is, a chart drew no
  // zero line before either, and a key nobody typed is not a decision
  const nature = axisNature(declared);
  // an independent channel has one guide and no domain by definition: each layer keeps its own scale
  if (declared.mode === 'independent') return { mode: 'independent', guide: 'per-layer', ...nature };
  // `bounds` is the axis's own nature too, but it rides the SHARED arm alone: an independent channel gives
  // every layer its own scale, so there is no one axis for one claim about the quantity (the def door
  // refuses it there by name, with the other keys an independent channel has no use for)
  return { mode: 'shared', domain: 'union', basis: declared.basis ?? 'table', guide: declared.guide ?? 'merged', ...(declared.zero !== undefined ? { zero: declared.zero } : {}), ...nature, ...(declared.bounds !== undefined ? { bounds: declared.bounds } : {}) };
}

/**
 * THE ONE OWNER OF THE ZERO DEFAULT. A declared `zero` is the answer — one
 * policy for the whole channel, because a stack cannot have two baselines.
 * With none declared the MARKS decide: any zero-anchored kind among them
 * anchors the whole frame at zero, and the def validator refuses a declared
 * `zero: false` under exactly that condition, so the two can never disagree.
 *
 * It is handed the kinds whose extent is read on the CHANNEL being folded
 * ({@link zeroAnchorsChannel}) — never every kind in the stack, or a bar would
 * drag the zero onto its own colour ramp and onto a histogram's bin axis.
 */
export function zeroPolicyFor(chartKinds: readonly (string | undefined)[], declared?: boolean, transform?: 'linear' | 'log'): boolean {
  // A LOGARITHMIC AXIS HAS NO ZERO, and this is the one predicate that says so — asked here, so no caller has to
  // remember it. The def door refuses a DECLARED `zero: true` beside `transform: 'log'`, so the only pair that
  // can reach this is a zero the MARKS implied, and those marks are refused a log axis on that very channel.
  if (transform === 'log') return false;
  if (declared !== undefined) return declared;
  return chartKinds.some((kind) => kind !== undefined && ZERO_ANCHORED_KINDS.includes(kind));
}

/** The scale kind a column type folds as, or undefined for a type nothing can be folded from (`'unknown'`). */
export function frameScaleOf(type: ColumnType): ResolvedDomain['scale'] | undefined {
  switch (type) {
    case 'number':
      return 'quantitative';
    case 'date':
      return 'temporal';
    case 'string':
    case 'boolean':
      return 'categorical';
    default:
      return undefined;
  }
}

/**
 * ONE NOTE ABOUT ONE FRAME — advice about a whole view's stack, which is why it
 * is not an `EncodingProblem`: that shape names a CHANNEL, a FIELD and a
 * severity of `refused`/`coerced`, and a frame note has none of the three
 * ("five layers on one frame" is about the stack, and nothing is refused).
 * Forcing it into that shape would mean inventing a channel and a severity, so
 * the notes ride on a row of their own kind.
 */
export interface FrameNote {
  readonly viewId: string;
  readonly sentence: string;
}

/**
 * More than {@link FRAME_LAYER_LINT} layers on one frame — the sentence a host
 * shows, or an empty list. ADVICE, never a refusal: a legitimate small-multiple
 * of five exists, so this says what a reader will struggle with and leaves the
 * choice with the author (`Dashboard.lintFrames` is the door it reaches a host
 * through).
 *
 * It asks for the NARROWEST thing it reads — a layer's id — rather than a whole
 * {@link FrameLayer}: counting layers needs no values, so a caller with only
 * the DEF (which is when this lint is useful, before any data is read) can ask
 * without inventing empty channels.
 */
export function frameLint(layers: readonly { readonly layerId: string }[]): readonly string[] {
  if (layers.length <= FRAME_LAYER_LINT) return [];
  return [`${layers.length} layers on one frame — past ${FRAME_LAYER_LINT} a reader cannot tell the marks apart; consider a frame of its own for ${layers.slice(FRAME_LAYER_LINT).map((l) => `"${l.layerId}"`).join(', ')}`];
}
