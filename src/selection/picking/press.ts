import type { Point } from '../../interaction/search/bounds.js';
import type { SearchBox } from '../../interaction/pointIndex.js';
import { rectHolds } from '../../interaction/contains.js';
import { withinTap } from '../brushRelease.js';
import { pickRegion, tracePick } from './region.js';
import { createPickPreview } from './preview.js';
import type { PickMode } from './types.js';

interface Anchor {
  pointerId: number;
  path: readonly Point[];
  state: 'held' | 'moved' | 'released';
  area: boolean;
}

export interface PickPress {
  /** Another pointer still has capture, or undefined if capture cannot be queried. */
  readonly held?: boolean;
  readonly touch?: boolean;
  readonly primary?: boolean;
  readonly button?: number;
  /** Pass false on controls, or when a modifier reserves the ordinary brush. */
  readonly draws?: boolean;
}

export interface PressOptions {
  readonly plot?: SearchBox;
  readonly mode?: PickMode;
  readonly radius?: number;
  readonly preview?: ReturnType<typeof createPickPreview>;
}

const valid = (at: Point) => Number.isFinite(at.x) && Number.isFinite(at.y);

/** Own one tracker per picture. The renderer projects points and supplies
 * capture facts. No raw event, DOM node or session enters the tracker. */
export function pressTracker({ mode = 'nearest', plot, radius, preview = createPickPreview() }: PressOptions = {}) {
  let anchor: Anchor | undefined;
  function down(pointerId: number, at: Point, press: PickPress = {}): 'ignore' | 'pinch' | 'draw' | 'brush' {
    const { held, touch, primary, button, draws } = press;
    // Without capture support there is no browser to tell us the first finger is held.
    const second = held === undefined && anchor?.area && anchor.pointerId !== pointerId;
    if (mode !== 'nearest' && touch && (held || primary === false || second)) {
      anchor = undefined;
      preview.show();
      return 'pinch';
    }
    if (button || held || !valid(at)) return 'ignore';
    const area = mode !== 'nearest' && !!plot && rectHolds(plot, at) && draws !== false;
    anchor = { pointerId, area, path: [at], state: 'held' };
    if (area) preview.show(anchor.path);
    return area ? 'draw' : 'brush';
  }

  function cancel(pointerId: number, lostCapture = false) {
    if (anchor?.pointerId !== pointerId || (lostCapture && !anchor.area)) return;
    anchor = undefined;
    preview.show();
  }

  function advance(pointerId: number, at: Point, release: boolean) {
    if (anchor?.pointerId !== pointerId || anchor.state !== 'held') return;
    if (!valid(at)) {
      cancel(pointerId);
      return;
    }
    if (anchor.area) {
      anchor.path = tracePick(mode, anchor.path, at);
      if (!release) {
        preview.show(anchor.path);
        return;
      }
      const shape = pickRegion(mode, anchor.path, radius);
      anchor = undefined;
      if (!shape) preview.show([], 'Draw a region. No change.');
      return shape;
    }
    const start = anchor.path[0]!;
    if (!withinTap(start.x, at.x) || !withinTap(start.y, at.y)) anchor.state = 'moved';
    else if (release) anchor.state = 'released';
  }

  return {
    preview,
    get pointerId() { return anchor?.pointerId; },
    drawsBrush: (id: number) => anchor?.pointerId === id && !anchor.area,
    tracking: (id: number) => anchor?.pointerId === id && anchor.state === 'held',
    down,
    move(pointerId: number, at: Point) { advance(pointerId, at, false); },
    up: (pointerId: number, at: Point) => advance(pointerId, at, true),
    cancel,
    /** Called by the ordinary brush's tap handler. A dragged press can never pick. */
    takeTap(id?: string | null, dotsOnly = false) {
      const press = anchor;
      anchor = undefined;
      if (press?.state !== 'released' || (dotsOnly && id == null)) return;
      return id ?? press.path[0]!;
    },
  };
}
