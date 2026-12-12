import { quote } from 'vizfootprint/def';
import { locatePort, noPlace, type BarFrame } from '../contract/locate.js';
import { domStage } from './domStage.js';
import { createPointer } from './play.js';
import { whereOnPage } from './where.js';

/** A moving pointer and its ring belong to one picture. Retire them if that picture moves. */
export function screenCue(showCursor: boolean) {
  let active: (() => void) | undefined;

  return {
    clear() {
      active?.();
    },
    visible() {
      return active !== undefined;
    },
    show(frame: () => BarFrame, label: string, measure: number, unit: string, current: () => boolean, glide: boolean, signal?: AbortSignal) {
      const { element, field } = frame();
      const locate = locatePort();
      locate.attach(question => {
        const place = frame().locate(question);
        // A zero-height rectangle can pass a hit test on the slot's transparent button.
        if (!place.found || place.kind !== 'box' || !(place.box.width > 0 && place.box.height > 0)) {
          return noPlace(question, 'not-drawn');
        }
        return place;
      });
      // Only the actual SVG that supplied this frame can answer. A label never becomes a selector.
      const where = whereOnPage({ querySelector: () => element });
      const stage = domStage({ fitNote: true, cursorOnHighlight: showCursor });
      const pointer = createPointer({
        stage,
        where(placement) {
          // Do not move the viewer to make a hidden mark look visible.
          const spot = where(placement, 'again');
          if (!current()) pointer.clear();
          return spot;
        },
      });
      const question = { kind: 'mark', mark: { by: 'category', field, category: label } } as const;
      const placement = { target: { on: 'chart', locate, question, element: 'svg' }, gesture: 'point' } as const;
      const words = quote(label) + ' · ' + measure + ' ' + unit;
      const stop = () => {
        active = undefined;
        window.removeEventListener('scroll', stop, true);
        window.removeEventListener('resize', stop);
        signal?.removeEventListener('abort', stop);
        pointer.dispose();
        stage.remove();
      };
      active = stop;
      window.addEventListener('scroll', stop, true);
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
