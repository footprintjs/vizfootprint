import { quote } from 'vizfootprint/def';
import { locatePort, noPlace, type ScreenBox } from '../contract/locate.js';
import type { CueFrame } from './screenProjection.js';
import { amountText } from '../primitives/amount.js';
import { seenAt } from '../onScreen/index.js';
import { scrollMoves } from '../onScreen/scrollMoves.js';
import { domStage } from './domStage.js';
import { createPointer, SAME_PLACE } from './play.js';
import { whereOnPage } from './where.js';

/** A region can be concave or consist of separated islands. Only use a hit
 * the browser assigns to this exact shape. Never point at its empty centre. */
function markBox(element: Element): ScreenBox {
  const box = element.getBoundingClientRect();
  if (element.localName === 'path') {
    for (const u of [0.5, 0.25, 0.75, 0.125, 0.875]) {
      for (const v of [0.5, 0.25, 0.75, 0.125, 0.875]) {
        const x = box.left + box.width * u;
        const y = box.top + box.height * v;
        if (seenAt(element, { x, y }).seen === 'yes') {
          if (u === 0.5 && v === 0.5) return box;
          return { left: x - 2, top: y - 2, width: 4, height: 4 };
        }
      }
    }
  }
  return box;
}

/** A moving pointer and its ring belong to one picture. Retire them if that picture moves. */
export function screenCue(showCursor: boolean) {
  let active: (() => void) | undefined;
  let ring: (() => boolean) | undefined;
  let aligned: (() => boolean) | undefined;

  return {
    clear() {
      active?.();
    },
    visible() {
      return active !== undefined;
    },
    showing: () => ring?.() ?? false,
    aligned: () => aligned!(),
    show(frame: () => CueFrame, label: string, measure: number, unit: string, current: () => boolean, glide: boolean, signal?: AbortSignal) {
      const initial = frame();
      const { element } = initial;
      const locate = locatePort();
      locate.attach(question => {
        const target = frame();
        const place = 'locate' in target ? target.locate(question)
          : { found: true, kind: 'box', box: markBox(target.element) } as const;
        // A zero-height rectangle can pass a hit test on the slot's transparent button.
        if (!place.found || place.kind !== 'box' || !(place.box.width > 0 && place.box.height > 0)) {
          return noPlace(question, 'not-drawn');
        }
        return place;
      });
      // Only the actual element that supplied this frame can answer. A label never becomes a selector.
      const where = whereOnPage({ querySelector: () => element });
      const stage = domStage({ cursorOnHighlight: showCursor });
      let anchor: ScreenBox;
      const pointer = createPointer({
        stage,
        where(placement) {
          // Do not move the viewer to make a hidden mark look visible.
          const spot = where(placement, 'again');
          if (spot.found) {
            const { left, top, width, height } = spot.box;
            anchor = { left, top, width, height };
          }
          if (!current()) pointer.clear();
          return spot;
        },
      });
      const question = { kind: 'mark', mark: { by: 'category', field: 'field' in initial ? initial.field : undefined, category: label } } as const;
      const placement = { target: { on: 'chart', locate, question, element: 'svg' }, gesture: 'point' } as const;
      const words = quote(label) + ' · ' + amountText(measure, unit);
      const stop = () => {
        active = undefined;
        ring = undefined;
        aligned = undefined;
        window.removeEventListener('scroll', scrolled, true);
        window.removeEventListener('resize', stop);
        signal?.removeEventListener('abort', stop);
        pointer.dispose();
        stage.remove();
      };
      // a chat or a list that scrolls beside the chart leaves the mark where it is
      const scrolled = (event: Event) => {
        if (scrollMoves(event, element)) stop();
      };
      active = stop;
      ring = stage.highlighting;
      // A repaint can move the SVG while preserving the same IDs and data.
      // Check the actual drawn target again without scrolling or revealing it.
      aligned = () => {
        if (!stage.highlighting()) return false;
        const now = where(placement, 'again');
        return now.found && (['left', 'top', 'width', 'height'] as const)
          .every(key => Math.abs(now.box[key] - anchor[key]) <= SAME_PLACE) && stage.highlighting();
      };
      window.addEventListener('scroll', scrolled, true);
      window.addEventListener('resize', stop);
      signal?.addEventListener('abort', stop);
      const finish = ({ status }: { status: string }) => {
        // A superseding read may already have a new cue of its own.
        if (active !== stop) return 'stopped';
        if (status !== 'shown') stop();
        return status;
      };
      if (signal?.aborted) return finish({ status: 'stopped' });
      if (!glide) return finish(pointer.point(placement, words));
      return pointer.play({ ...placement, words }, current, { landOn: ['shown'] }).then(finish);
    },
  };
}
