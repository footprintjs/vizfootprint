import type { LandingStatus, Spot } from '../types.js';
import type { ScreenPoint, ScreenBox } from '../../contract/locate.js';

/** How far, in CSS pixels, a place may be from where the arrow was sent and still be the same place. */
export const SAME_PLACE = 2;

/** Every end of a play after which the act lands by default: all but `stopped` and `overtaken`, which never land. */
export const LANDS_ON: readonly LandingStatus[] = ['pressed', 'shown', 'no-place', 'not-seen', 'moved'];

export const near = (a: ScreenPoint, b: ScreenPoint): boolean => Math.abs(a.x - b.x) <= SAME_PLACE && Math.abs(a.y - b.y) <= SAME_PLACE;

type Found = Extract<Spot, { readonly found: true }>;

/** The rectangle a drag has grown when the arrow is at `at`: from where it began to the arrow, and across the whole place on the axis it does not move along. */
export function grown(spot: Found, at: ScreenPoint): ScreenBox {
  const { from, to, box } = spot;
  const [left, right] = from.x === to.x ? [box.left, box.left + box.width] : [Math.min(from.x, at.x), Math.max(from.x, at.x)];
  const [top, bottom] = from.y === to.y ? [box.top, box.top + box.height] : [Math.min(from.y, at.y), Math.max(from.y, at.y)];
  return { left, top, width: right - left, height: bottom - top };
}

/** The middle of the host's window, or `undefined` where it has none. */
export function windowMiddle(): ScreenPoint | undefined {
  const { innerWidth, innerHeight } = globalThis as { innerWidth?: unknown; innerHeight?: unknown };
  return typeof innerWidth === 'number' && typeof innerHeight === 'number' ? { x: innerWidth / 2, y: innerHeight / 2 } : undefined;
}

/** One act's hold on the pointer: open while `end` is unset, then how it ended; `thrown` is the first error a host call made on its behalf. */
export interface Hold {
  end?: 'stopped' | 'overtaken' | 'failed';
  thrown?: { readonly error: unknown };
  /** Told when the act ends: a wait that holds the pointer (`until`) stops waiting then. */
  wake?: () => void;
}

/** Run a host call whose throw is a second error: the first one wins, so this one is let go. */
export const quietly = (call: () => void): void => {
  try {
    call();
  } catch {
    // the first error wins
  }
};
