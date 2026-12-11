import { quote } from 'vizfootprint/def';
import { locatePort, noPlace, type BarFrame } from '../contract/locate.js';
import { domStage, type DomStage } from './domStage.js';
import { createPointer } from './play.js';
import { whereOnPage } from './where.js';

/** A fixed ring belongs to a particular picture. Retire it if that picture moves. */
export function screenCue() {
  let stage: DomStage | undefined;
  const clear = () => {
    window.removeEventListener('scroll', clear, true);
    window.removeEventListener('resize', clear);
    stage?.remove();
    stage = undefined;
  };

  return {
    clear() {
      if (stage) clear();
    },
    show(frame: BarFrame, label: string, measure: number, unit: string, current: () => boolean) {
      const locate = locatePort();
      locate.attach(question => {
        const place = frame.locate(question);
        // A zero-height rectangle can pass a hit test on the slot's transparent button.
        if (!place.found || place.kind !== 'box' || !(place.box.width > 0 && place.box.height > 0)) {
          return noPlace(question, 'not-drawn');
        }
        return place;
      });
      // Only the actual SVG that supplied this frame can answer. A label never becomes a selector.
      const where = whereOnPage({ querySelector: () => frame.element });
      stage = domStage({ fitNote: true });
      const pointer = createPointer({
        stage,
        where(placement) {
          // Do not move the viewer to make a hidden mark look visible.
          const spot = where(placement, 'again');
          if (!current()) pointer.clear();
          return spot;
        },
      });
      const question = { kind: 'mark', mark: { by: 'category', field: frame.field, category: label } } as const;
      const result = pointer.point({ target: { on: 'chart', locate, question, element: 'svg' }, gesture: 'point' },
        quote(label) + ' · ' + measure + ' ' + unit);
      if (result.status === 'shown') {
        window.addEventListener('scroll', clear, true);
        window.addEventListener('resize', clear);
      } else clear();
      return result.status;
    },
  };
}
