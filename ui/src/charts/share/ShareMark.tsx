/**
 * THE DRAWING of a highlighted part, one look for every chart.
 *
 * TWO CHANNELS, kept apart. A mark's OUTLINE says the reader's own gesture and
 * nothing else (selected, excluded, brushed, the focus ring): it stays the
 * chart's. The FILL says the highlighted part, and this file draws all of it:
 *
 *   - the mark's total as CONTEXT: its own colour at a fifth of its strength,
 *     with a thin edge in that colour, the same in every state. A mark too
 *     THIN for an edge to leave an interior (under `EDGE_ROOM` wide or tall)
 *     has no edge: there the edge would be the whole mark, at full strength,
 *     and a known zero would be drawn as a full part;
 *   - a known part above zero, SOLID in the full colour, the same width,
 *     rising from the baseline on the total's own scale and ending at a LEVEL
 *     LINE in the theme's ink;
 *   - a known zero: the context alone;
 *   - a part that is NOT KNOWN: the context under a HATCH in the theme's ink
 *     (`hatch.ts`). One sign, and in the fill, so the reader's own outline
 *     painted over the mark cannot hide it.
 *
 * The paint is written on the elements, not in the stylesheet, so
 * `contrast.test.ts` measures the numbers that are drawn. Where a colour token
 * is not defined, a `fill` falls back to SVG's own black, which is how the
 * chart's own mark is black there, but a `stroke` falls back to none. So the
 * strokes drawn here sit in a group whose stroke is `currentColor`: with no
 * token they take the text colour of the place the chart is mounted in (black
 * on an unstyled page, like the mark) and show wherever the mark does. None
 * of the elements takes the pointer (an inline style, which a stacked frame's
 * `pointer-events: auto` rule cannot override): the chart's own mark stays
 * the one target.
 */
import type { JSX } from 'react';
import { hatchPath } from './hatch.js';
import type { Share } from './rule.js';

/** How strong the context's fill is. Mosaic's default for marks outside a highlight (`opacity: 0.2`). */
export const CONTEXT_OPACITY = 0.2;
/** The ink of what the fill says about the part, the level line and the hatch: the theme's text ink, which stands against the page in both themes. */
export const SHARE_INK = 'var(--vzf-ink)';
/** A mark under this many pixels wide or tall has no room for the context's edge: a 1px edge centred on its outline would cover a third of it or more, in the full colour. */
const EDGE_ROOM = 3;
/** What a stroke of this drawing is where its colour token is not defined: the text colour around the chart. Not a colour chosen here. */
const NO_TOKEN_STROKE = 'currentColor';

const INERT = { pointerEvents: 'none' } as const;

/**
 * How tall the solid part is, in the pixels the total is `totalHeight` tall
 * in. On the total's own scale, with two floors where the total has room for
 * both (2px or taller): a part above zero is at least one pixel, so 1 of
 * 100000 is seen, and a part short of its total leaves at least one pixel of
 * the muted total above it, so 99999 of 100000 never looks full. A full part
 * is the whole height; no part is taller than its total.
 */
export function partHeight(share: Share, totalHeight: number): number {
  if (share.state !== 'known' || share.part === 0) return 0;
  if (share.part === share.total) return totalHeight;
  const seen = Math.max(1, (share.part / share.total) * totalHeight);
  return Math.min(totalHeight >= 2 ? totalHeight - 1 : totalHeight, seen);
}

/**
 * What the chart's own mark wears while a share is drawn beneath it: no fill.
 * The mark keeps its place, its outline, its name and its gestures, on top, so
 * the solid part never covers the selection outline. Nothing for `none`.
 */
export function shareCover(share: Share): { readonly fillOpacity?: 0 } {
  return share.state === 'none' ? {} : { fillOpacity: 0 };
}

export interface ShareMarkProps {
  readonly share: Share;
  /** The total's own box, as the chart draws it. */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly rx?: number;
  /** The mark's own colour. */
  readonly colour: string;
  /** Optional fill for the solid part. */
  readonly partColour?: string;
}

/** The context, the solid part and the hatch of one mark. Draw it BEFORE the chart's own mark; nothing for `none`. */
export function ShareMark({ share, x, y, width, height, rx, colour, partColour = colour }: ShareMarkProps): JSX.Element | null {
  if (share.state === 'none') return null;
  const part = partHeight(share, height);
  const level = y + height - part;
  const hatch = share.state === 'unknown' ? hatchPath(x, y, width, height) : '';
  const edge = width >= EDGE_ROOM && height >= EDGE_ROOM ? colour : 'none';
  return (
    <g className="vzf-share" stroke={NO_TOKEN_STROKE} aria-hidden="true">
      <rect className="vzf-share-context" x={x} y={y} width={width} height={height} rx={rx} fill={colour} fillOpacity={CONTEXT_OPACITY} stroke={edge} strokeWidth={1} aria-hidden="true" style={INERT} />
      {hatch !== '' && <path className="vzf-share-unknown" d={hatch} fill="none" stroke={SHARE_INK} strokeWidth={1} aria-hidden="true" style={INERT} />}
      {part > 0 && <rect className="vzf-share-part" x={x} y={level} width={width} height={part} rx={rx} fill={partColour} stroke="none" aria-hidden="true" style={INERT} />}
      {part > 0 && <line className="vzf-share-level" x1={x} y1={level} x2={x + width} y2={level} stroke={SHARE_INK} strokeWidth={1} aria-hidden="true" style={INERT} />}
    </g>
  );
}
