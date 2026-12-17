import type { AxisSide } from '../../primitives/scales.js';
import type { VizFrameLayer } from './layout.js';

/** What the frame decided for one layer's guide: none (the frame's), its own pair (a single layer), or its own y on one edge — and, on a two-scale frame, the hue that y is drawn in (the two-axis figure). */
export type LayerGuide = { readonly axes: false } | { readonly axes: true } | { readonly axes: 'y'; readonly axisSide: AxisSide; readonly scaleHue?: string };

/** The two edges, in the order own-y layers take them: the first on the left, the second on the right. A third goes round again to the left — visible, never hidden (it is refused upstream, in words). */
const SIDES: readonly AxisSide[] = ['left', 'right'];

/** The hue each edge's scale is drawn in — the frame's to hand out, the layer's only to draw with; the values are in `styles.css` beside the other tokens, for both grounds. */
const SIDE_HUES: Readonly<Record<AxisSide, string>> = Object.freeze({ left: 'var(--vzf-scale-left)', right: 'var(--vzf-scale-right)' });

/**
 * DOES THIS FRAME DRAW TWO Y SCALES — the one question the hues hang on, and
 * the only place it is asked. TWO layers whose y is their own, and the frame's
 * own WORDS to say so: the sentence is what decides that two axes are two
 * SCALES rather than one scale drawn on both edges (`twoScalesSentence`'s
 * owner, `contract/renderers.tsx` · `frameWords`, says nothing for a shared y
 * — heights across it ARE comparable), so the hue rides with the words and is
 * never the cue on its own. A third own y would have no third hue, so a frame
 * drawing three hands out none rather than repeating one.
 */
function twoScaleInk(layers: readonly VizFrameLayer[], words: string | undefined): boolean {
  return words !== undefined && layers.filter((layer) => layer.ownY === true).length === SIDES.length;
}

/**
 * WHO DRAWS WHICH AXIS, per layer, in declaration order — the ONE place this
 * component decides it. Merged: nobody but the frame. Per-layer on a single
 * layer: that layer, both axes (unchanged from before sides existed). Per-layer
 * on two or more: the frame draws what it was given (x, once), and each own-y
 * layer draws only its y, on the next free edge — in that edge's hue when this
 * is the two-scale figure (`twoScaleInk`), and in the ink otherwise.
 */
export function layerGuides(layers: readonly VizFrameLayer[], guide: 'merged' | 'per-layer', words: string | undefined): readonly LayerGuide[] {
  if (guide === 'merged') return layers.map(() => ({ axes: false }));
  if (layers.length === 1) return [{ axes: true }];
  const hued = twoScaleInk(layers, words);
  let taken = 0;
  return layers.map((layer) => {
    if (layer.ownY !== true) return { axes: false };
    const axisSide = SIDES[taken++ % SIDES.length]!;
    // the key is ABSENT where there is no hue, so what an unhued layer is handed is what it was always handed
    return { axes: 'y', axisSide, ...(hued ? { scaleHue: SIDE_HUES[axisSide] } : {}) };
  });
}
