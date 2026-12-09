// @vitest-environment jsdom
/**
 * THE HIGHLIGHTED PART takes no gesture: pointer and keyboard reach the single
 * target the chart has without a highlight, and emit what they emit without one.
 * The case table is at the top of `highlightedPart.test.tsx`.
 */
import { describe, expect, it } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { ABSENT, DOORS, SIZE, draw, read, reset, resetAfterEach, type Mark, type Drawn } from './highlightedPart.coverage.helpers.js';

import { polyfillPointerEvent } from './pointerEvent.coverage.helpers.js';

polyfillPointerEvent();
resetAfterEach();

// ── gestures ──────────────────────────────────────────────────────────────────

describe('POINTER AND KEYBOARD — the single target main has, with the same emissions', () => {
  const marks: Mark[] = [{ name: 'A', total: 4, sent: 1 }, { name: 'B', total: 2, sent: 9 }, { name: 'C', total: 1, sent: 0 }];
  const plain = marks.map((m) => ({ ...m, sent: ABSENT }));

  it.each(DOORS)('bar, %s: click, Enter, Space and shift-click on the bar and on its column emit what they emit without a highlight; one button per bar', (door) => {
    const gestures = (drawn: Drawn): unknown[] => {
      const a = read('bar', drawn.svg, 0);
      fireEvent.click(a.button);
      fireEvent.keyDown(a.button, { key: 'Enter' });
      fireEvent.keyDown(a.button, { key: ' ' });
      fireEvent.click(a.button, { shiftKey: true });
      fireEvent.click(a.g.querySelector('.vzf-mark-hit')!);
      fireEvent.click(read('bar', drawn.svg, 1).button);
      return drawn.emit.mock.calls.map((call) => call[0]);
    };
    const without = gestures(draw('bar', door, plain));
    expect(without).toHaveLength(6);
    expect(without[0]).toEqual({ rawValue: 'A', encoding: { kind: 'point', field: 'category' } });
    reset();
    const drawn = draw('bar', door, marks);
    expect(gestures(drawn)).toEqual(without);
    // the bar is still the only button and the only tab stop of its group, and the share is not in the accessibility tree
    for (const i of [0, 1, 2]) {
      const g = read('bar', drawn.svg, i).g;
      expect([...g.querySelectorAll('[role="button"]')].map((b) => b.getAttribute('class')!.split(' ')[0])).toEqual(['vzf-barrect']);
      expect(g.querySelectorAll('[tabindex]')).toHaveLength(1);
    }
    // a click that lands on a share element reaches no handler of its own: nothing new is emitted
    drawn.emit.mockClear();
    const shareOf = [...drawn.svg.querySelectorAll('.vzf-share, .vzf-share-context, .vzf-share-part, .vzf-share-level, .vzf-share-unknown')];
    expect(shareOf.map((el) => el.getAttribute('class'))).toEqual(['vzf-share', 'vzf-share-context', 'vzf-share-part', 'vzf-share-level', 'vzf-share', 'vzf-share-context', 'vzf-share-unknown', 'vzf-share', 'vzf-share-context']);
    for (const el of shareOf.filter((el) => el.tagName !== 'g')) {
      fireEvent.click(el);
      expect((el as SVGElement).style.pointerEvents).toBe('none');
      expect(el.getAttribute('aria-hidden')).toBe('true');
    }
    expect(drawn.emit).not.toHaveBeenCalled();
  });

  it.each(DOORS)('histogram, %s: a tap on any element of a bin, Enter, Space and a drag emit the bin’s interval, as without a highlight', (door) => {
    const width = SIZE.width;
    // bin i spans [2i, 2i+2) of [0, 6], the last closed, across the plot (PAD 30 each side)
    const centre = (i: number): number => 30 + ((2 * i + 1) / 6) * (width - 60);
    /** Every drawn element of a bin: the share's group is read as the elements in it. */
    const drawnIn = (g: Element): Element[] => [...g.children].flatMap((el) => (el.matches('.vzf-share') ? [...el.children] : [el]));
    const gestures = (drawn: Drawn): unknown[] => {
      const a = read('histogram', drawn.svg, 0);
      for (const el of drawnIn(a.g)) {
        fireEvent.pointerDown(el, { clientX: centre(0), pointerId: 1 });
        fireEvent.pointerUp(el, { clientX: centre(0), pointerId: 1 });
      }
      fireEvent.keyDown(a.button, { key: 'Enter' });
      fireEvent.keyDown(a.button, { key: ' ' });
      const first = a.g.firstElementChild!;
      fireEvent.pointerDown(first, { clientX: centre(0), pointerId: 1 });
      fireEvent.pointerMove(drawn.svg, { clientX: centre(1), pointerId: 1 });
      fireEvent.pointerUp(drawn.svg, { clientX: centre(1), pointerId: 1 });
      return drawn.emit.mock.calls.map((call) => call[0]);
    };
    const without = gestures(draw('histogram', door, plain));
    const bin = { rawValue: [0, { exclusive: 2 }], encoding: { kind: 'interval', field: 't' } };
    // three elements without a highlight (bar, label, hit column), then Enter, Space, and the drag across two bins
    expect(without).toEqual([bin, bin, bin, bin, bin, { rawValue: [0, { exclusive: 4 }], encoding: { kind: 'interval', field: 't' } }]);
    reset();
    const drawn = draw('histogram', door, marks);
    const a = read('histogram', drawn.svg, 0);
    expect(drawnIn(a.g).map((el) => el.getAttribute('class'))).toEqual(['vzf-share-context', 'vzf-share-part', 'vzf-share-level', 'vzf-histbar', 'vzf-barval', 'vzf-hist-hit']);
    expect(gestures(drawn)).toEqual([bin, bin, bin, ...without]);
    for (const i of [0, 1, 2]) {
      const g = read('histogram', drawn.svg, i).g;
      expect([...g.querySelectorAll('[role="button"]')].map((b) => b.getAttribute('class'))).toEqual(['vzf-hist-hit']);
      expect(g.lastElementChild!.getAttribute('class')).toBe('vzf-hist-hit');
      for (const el of g.querySelectorAll('.vzf-share-context, .vzf-share-part, .vzf-share-level, .vzf-share-unknown')) expect((el as SVGElement).style.pointerEvents).toBe('none');
    }
    // the bin whose part is not known: a tap on its hatch is a tap on the bin, like any other element of it
    const b = read('histogram', drawn.svg, 1);
    expect(drawnIn(b.g).map((el) => el.getAttribute('class'))).toEqual(['vzf-share-context', 'vzf-share-unknown', 'vzf-histbar', 'vzf-barval', 'vzf-hist-hit']);
    drawn.emit.mockClear();
    fireEvent.pointerDown(b.hatch!, { clientX: centre(1), pointerId: 1 });
    fireEvent.pointerUp(b.hatch!, { clientX: centre(1), pointerId: 1 });
    expect(drawn.emit.mock.calls.map((call) => call[0])).toEqual([{ rawValue: [2, { exclusive: 4 }], encoding: { kind: 'interval', field: 't' } }]);
  });
});
