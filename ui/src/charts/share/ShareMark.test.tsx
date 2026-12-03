// @vitest-environment jsdom
/**
 * THE DRAWING, one row per state (the total's box is x 10, y 20, 30 wide, 100 tall; baseline at 120):
 *
 * | state          | context (the total)                      | solid part            | level line   |
 * |----------------|------------------------------------------|-----------------------|--------------|
 * | none           | not drawn                                | not drawn             | not drawn    |
 * | known 0 of 4   | the box, fill 0.2, solid outline         | not drawn             | not drawn    |
 * | known 1 of 4   | the same                                 | same x and width, 25 tall, on the baseline | at its top |
 * | known 4 of 4   | the same                                 | the whole box         | at its top   |
 * | unknown        | the box, fill 0.2, DASHED outline        | not drawn             | not drawn    |
 * | 1 of 100000    | the same as known                        | 1 px, never less      | at its top   |
 * | a total 0.4 px tall | the box                             | 0.4 px, never taller than its total | at its top |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { CONTEXT_OPACITY, LEVEL_INK, ShareMark, UNKNOWN_DASH, partHeight, shareCover } from './ShareMark.js';
import type { Share } from './rule.js';

afterEach(cleanup);

const BOX = { x: 10, y: 20, width: 30, height: 100 };
const draw = (share: Share, box = BOX) => {
  const { container } = render(
    <svg>
      <ShareMark share={share} {...box} rx={3} colour="#123456" />
    </svg>,
  );
  const num = (el: Element | null, name: string): number => Number(el!.getAttribute(name));
  return { svg: container.querySelector('svg')!, context: container.querySelector('.vzf-share-context'), part: container.querySelector('.vzf-share-part'), level: container.querySelector('.vzf-share-level'), num };
};

describe('partHeight — on the total’s own scale', () => {
  it('is the part’s fraction of the total’s height', () => {
    expect(partHeight({ state: 'known', part: 1, total: 4 }, 100)).toBe(25);
    expect(partHeight({ state: 'known', part: 4, total: 4 }, 100)).toBe(100);
    expect(partHeight({ state: 'known', part: 1.5, total: 2 }, 80)).toBe(60);
  });
  it('is nothing for zero, for unknown and for none', () => {
    expect(partHeight({ state: 'known', part: 0, total: 4 }, 100)).toBe(0);
    expect(partHeight({ state: 'unknown', total: 4 }, 100)).toBe(0);
    expect(partHeight({ state: 'none' }, 100)).toBe(0);
  });
  it('a part above zero is at least one pixel, and never taller than its total', () => {
    expect(partHeight({ state: 'known', part: 1, total: 100000 }, 232)).toBe(1);
    expect(partHeight({ state: 'known', part: 1, total: 500 }, 0.4)).toBe(0.4);
    expect(partHeight({ state: 'known', part: 499, total: 500 }, 0.4)).toBe(0.4);
  });
});

describe('<ShareMark>', () => {
  it('none draws nothing at all', () => {
    expect(draw({ state: 'none' }).svg.children).toHaveLength(0);
  });

  it('known part: the total as muted context with a thin outline in its own colour, then the solid part, then its level line', () => {
    const { svg, context, part, level, num } = draw({ state: 'known', part: 1, total: 4 });
    expect([...svg.children].map((el) => el.getAttribute('class'))).toEqual(['vzf-share-context', 'vzf-share-part', 'vzf-share-level']);
    // the context IS the total's box, in the mark's colour at the context strength, outlined in that colour
    expect(['x', 'y', 'width', 'height', 'rx'].map((a) => num(context, a))).toEqual([10, 20, 30, 100, 3]);
    expect(context!.getAttribute('fill')).toBe('#123456');
    expect(num(context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
    expect(CONTEXT_OPACITY).toBeLessThan(0.5);
    expect(context!.getAttribute('stroke')).toBe('#123456');
    expect(num(context, 'stroke-width')).toBe(1);
    expect(context!.hasAttribute('stroke-dasharray')).toBe(false);
    // the solid part: the same x and width, a quarter of the height, standing on the baseline, in the full colour
    expect(['x', 'y', 'width', 'height', 'rx'].map((a) => num(part, a))).toEqual([10, 95, 30, 25, 3]);
    expect(num(part, 'y') + num(part, 'height')).toBe(BOX.y + BOX.height);
    expect(part!.getAttribute('fill')).toBe('#123456');
    expect(part!.hasAttribute('fill-opacity')).toBe(false);
    // the level line: across the part's whole width at its top, in the theme's ink
    expect(['x1', 'y1', 'x2', 'y2'].map((a) => num(level, a))).toEqual([10, 95, 40, 95]);
    expect(level!.getAttribute('stroke')).toBe(LEVEL_INK);
    expect(LEVEL_INK).toBe('var(--vzf-ink)');
    expect(num(level, 'stroke-width')).toBe(1);
  });

  it('known all: the solid part is the whole box', () => {
    const { part, level, num } = draw({ state: 'known', part: 4, total: 4 });
    expect(['x', 'y', 'width', 'height'].map((a) => num(part, a))).toEqual([10, 20, 30, 100]);
    expect(num(level, 'y1')).toBe(20);
  });

  it('known zero: the context alone, outline solid — zero is known', () => {
    const { context, part, level } = draw({ state: 'known', part: 0, total: 4 });
    expect(context!.getAttribute('class')).toBe('vzf-share-context');
    expect(context!.hasAttribute('stroke-dasharray')).toBe(false);
    expect([part, level]).toEqual([null, null]);
  });

  it('unknown: the context alone, its outline DASHED, and no solid part', () => {
    const { context, part, level, num } = draw({ state: 'unknown', total: 4 });
    expect(context!.getAttribute('class')).toBe('vzf-share-context vzf-share-unknown');
    expect(context!.getAttribute('stroke-dasharray')).toBe(UNKNOWN_DASH);
    expect(num(context, 'fill-opacity')).toBe(CONTEXT_OPACITY);
    expect([part, level]).toEqual([null, null]);
  });

  it('a tiny part is one pixel on the baseline; a part of a total under a pixel is that total', () => {
    const tiny = draw({ state: 'known', part: 1, total: 100000 });
    expect([tiny.num(tiny.part, 'y'), tiny.num(tiny.part, 'height')]).toEqual([119, 1]);
    cleanup();
    const flat = draw({ state: 'known', part: 1, total: 500 }, { ...BOX, y: 119.6, height: 0.4 });
    expect(flat.num(flat.part, 'height')).toBeCloseTo(0.4, 9);
    expect(flat.num(flat.part, 'y')).toBeCloseTo(119.6, 9);
  });

  it('nothing it draws is a target or is spoken: each element is inert inline and hidden from the accessibility tree', () => {
    const { svg } = draw({ state: 'known', part: 1, total: 4 });
    expect(svg.children).toHaveLength(3);
    for (const el of svg.children) {
      expect((el as SVGElement).style.pointerEvents).toBe('none');
      expect(el.getAttribute('aria-hidden')).toBe('true');
      expect(el.hasAttribute('role')).toBe(false);
      expect(el.hasAttribute('tabindex')).toBe(false);
    }
  });
});

describe('shareCover — what the chart’s own mark wears over a share', () => {
  it('no fill over a share, so the context and the part show through and the mark’s outline stays on top; nothing for none', () => {
    expect(shareCover({ state: 'known', part: 1, total: 4 })).toEqual({ fillOpacity: 0 });
    expect(shareCover({ state: 'unknown', total: 4 })).toEqual({ fillOpacity: 0 });
    expect(shareCover({ state: 'none' })).toEqual({});
  });
});
