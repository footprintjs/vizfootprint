/**
 * THE DRAWING of a highlighted part, one look for every chart: the mark's
 * total stays as CONTEXT (its own colour at a fifth of its strength, inside a
 * thin outline in that colour), the known part is SOLID in the full colour,
 * the same width, rising from the baseline on the total's own scale, and it
 * ends at a LEVEL LINE in the theme's ink. A mark whose part is not known is
 * the context alone, its outline dashed.
 *
 * The paint is written on the elements, not in the stylesheet, so an unstyled
 * mount draws the same picture and `contrast.test.ts` measures the numbers
 * that are drawn. None of the three takes the pointer (an inline style, which
 * a stacked frame's `pointer-events: auto` rule cannot override): the chart's
 * own mark stays the one target.
 */
import type { Share } from './rule.js';

/** How strong the context's fill is. Mosaic's default for marks outside a highlight (`opacity: 0.2`). */
export const CONTEXT_OPACITY = 0.2;
/** The outline of a mark whose highlighted part is not known. Longer than the excluded mark's `2 2`, and thinner. */
export const UNKNOWN_DASH = '4 3';
/** The ink of the line a solid part ends at: the theme's text ink, which stands against the page in both themes. */
export const LEVEL_INK = 'var(--vzf-ink)';

const INERT = { pointerEvents: 'none' } as const;

/**
 * How tall the solid part is, in the pixels the total is `totalHeight` tall
 * in. On the total's own scale; a part above zero is at least one pixel, so
 * 1 of 100000 is seen, and never taller than its total.
 */
export function partHeight(share: Share, totalHeight: number): number {
  if (share.state !== 'known' || share.part === 0) return 0;
  return Math.min(totalHeight, Math.max(1, (share.part / share.total) * totalHeight));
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
}

/** The context and the solid part of one mark. Draw it BEFORE the chart's own mark; nothing for `none`. */
export function ShareMark({ share, x, y, width, height, rx, colour }: ShareMarkProps): JSX.Element | null {
  if (share.state === 'none') return null;
  const part = partHeight(share, height);
  const level = y + height - part;
  return (
    <>
      <rect
        className={`vzf-share-context${share.state === 'unknown' ? ' vzf-share-unknown' : ''}`}
        x={x}
        y={y}
        width={width}
        height={height}
        rx={rx}
        fill={colour}
        fillOpacity={CONTEXT_OPACITY}
        stroke={colour}
        strokeWidth={1}
        strokeDasharray={share.state === 'unknown' ? UNKNOWN_DASH : undefined}
        aria-hidden="true"
        style={INERT}
      />
      {part > 0 && <rect className="vzf-share-part" x={x} y={level} width={width} height={part} rx={rx} fill={colour} aria-hidden="true" style={INERT} />}
      {part > 0 && <line className="vzf-share-level" x1={x} y1={level} x2={x + width} y2={level} stroke={LEVEL_INK} strokeWidth={1} aria-hidden="true" style={INERT} />}
    </>
  );
}
