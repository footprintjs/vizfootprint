/**
 * A MARK INSIDE A FRAME THAT SCROLLS BOTH WAYS, as a map drawn one to one does. The same rules as for the rows of a
 * table (`./inView.ts`): a read moves nothing, and bringing a mark into view is a step of its own, by the least move,
 * inside this frame only.
 */
import { noPlace, type LocatePort, type ScreenBox } from '../../contract/locate.js';
import { nearestMove, viewOf } from './inView.js';

/** The part of the box the frame shows, or nothing when less than a pixel of it does. A point has no size, and is in or out. `size` asks for a frame of another size at the same place. */
export function shownPart(frame: HTMLElement, { left, top, width, height }: ScreenBox, size?: Pick<Element, 'clientWidth' | 'clientHeight'>): ScreenBox | undefined {
  const view = viewOf(frame, undefined, size);
  const [from, over] = [Math.max(left, view.left), Math.max(top, view.top)];
  const [across, down] = [Math.min(left + width, view.right) - from, Math.min(top + height, view.bottom) - over];
  return across < Math.min(1, width) || down < Math.min(1, height) ? undefined : { left: from, top: over, width: across, height: down };
}

/** Scroll the frame by the least that shows the box with `around` pixels of the frame on every side. Of a box larger than the frame, its left and its top. */
export function bringIntoView(frame: HTMLElement, { left, top, width, height }: ScreenBox, around: number): void {
  const view = viewOf(frame, undefined), { scaleX, scaleY } = view;
  const [across, down] = [around * scaleX, around * scaleY];
  frame.scrollLeft += nearestMove({ top: left - across, bottom: left + width + across }, { top: view.left, bottom: view.right }) / scaleX;
  frame.scrollTop += nearestMove({ top: top - down, bottom: top + height + down }, view) / scaleY;
}

/** Scroll the middle of the box to the middle of the frame, as far as there is something to scroll. */
export function centreInView(frame: HTMLElement, { left, top, width, height }: ScreenBox): void {
  const view = viewOf(frame, undefined);
  frame.scrollLeft += (left + width / 2 - (view.left + view.right) / 2) / view.scaleX;
  frame.scrollTop += (top + height / 2 - (view.top + view.bottom) / 2) / view.scaleY;
}

const boxOf = (place: Extract<ReturnType<LocatePort['locate']>, { readonly found: true }>): ScreenBox =>
  (place.kind === 'box' ? place.box : { left: place.point.x, top: place.point.y, width: 0, height: 0 });

/** The host's port over marks in such a frame: one out of view is `scrolled-out`, and `reveal` brings it in. */
export function portInFrame(port: LocatePort, frame: () => HTMLElement, around: number): LocatePort {
  return {
    ...port,
    attach: (locator) => port.attach((question) => {
      const place = locator(question);
      const shown = place.found && shownPart(frame(), boxOf(place));
      if (!place.found) return place;
      if (!shown) return noPlace(question, 'scrolled-out');
      return place.kind === 'box' ? { ...place, box: shown } : place;
    }, (question) => {
      const place = locator(question);
      if (place.found) bringIntoView(frame(), boxOf(place), around);
    }),
  };
}
