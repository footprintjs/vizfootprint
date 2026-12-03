// @vitest-environment jsdom
/**
 * THE DRAWING, one row per state (the total's box is x 10, y 20, 30 wide, 100 tall; baseline at 120):
 *
 * | state          | context (the total)                 | solid part                                 | level line | hatch            |
 * |----------------|-------------------------------------|--------------------------------------------|------------|------------------|
 * | none           | not drawn                           | not drawn                                  | not drawn  | not drawn        |
 * | known 0 of 4   | the box, fill 0.2, a thin edge      | not drawn                                  | not drawn  | not drawn        |
 * | known 1 of 4   | the same                            | same x and width, 25 tall, on the baseline | at its top | not drawn        |
 * | known 4 of 4   | the same                            | the whole box                              | at its top | not drawn        |
 * | not known      | the same, to the letter             | not drawn                                  | not drawn  | ink lines over the whole box |
 * | 1 of 100000    | the same                            | 1 px, never less                           | at its top | not drawn        |
 * | 99999 of 100000 | the same                           | 1 px short of the top, never full          | at its top | not drawn        |
 * | a total 0.4 px tall | the box                        | 0.4 px, never taller than its total        | at its top | not drawn        |
 * | a THIN mark (under 3 px wide or tall) | the box, fill 0.2, NO edge: the edge would be the whole mark at full strength | as above | as above | as above |
 * | no colour token defined | every stroke falls back to the text colour around the chart: the group's stroke is `currentColor` |
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { CONTEXT_OPACITY, SHARE_INK, ShareMark, partHeight, shareCover } from './ShareMark.js';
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
  return { svg: container.querySelector('svg')!, group: container.querySelector('svg > g'), context: container.querySelector('.vzf-share-context'), part: container.querySelector('.vzf-share-part'), level: container.querySelector('.vzf-share-level'), hatch: container.querySelector('.vzf-share-unknown'), num };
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
  it('a part short of its total never looks full: one pixel of the total stays above it, where the total is two pixels or taller', () => {
    expect(partHeight({ state: 'known', part: 99999, total: 100000 }, 272)).toBe(271);
    expect(partHeight({ state: 'known', part: 99999, total: 100000 }, 2)).toBe(1);
    // the two floors meet on a total exactly two pixels tall: one pixel of part, one of total
    expect(partHeight({ state: 'known', part: 1, total: 100000 }, 2)).toBe(1);
    // under two pixels there is no room for both: the part is seen, as before
    expect(partHeight({ state: 'known', part: 99999, total: 100000 }, 1.9)).toBeCloseTo(1.899981, 9);
    // a FULL part is the whole height, to the pixel
    expect(partHeight({ state: 'known', part: 100000, total: 100000 }, 272)).toBe(272);
    // …and a part that is not near either end is untouched
    expect(partHeight({ state: 'known', part: 271, total: 272 }, 272)).toBe(271);
    expect(partHeight({ state: 'known', part: 271.5, total: 272 }, 272)).toBe(271);
  });
});

describe('<ShareMark>', () => {
  it('none draws nothing at all', () => {
    expect(draw({ state: 'none' }).svg.children).toHaveLength(0);
  });

  it('known part: the total as muted context with a thin outline in its own colour, then the solid part, then its level line', () => {
    const { svg, group, context, part, level, num } = draw({ state: 'known', part: 1, total: 4 });
    expect([...svg.children].map((el) => [el.tagName, el.getAttribute('class')])).toEqual([['g', 'vzf-share']]);
    expect([...group!.children].map((el) => el.getAttribute('class'))).toEqual(['vzf-share-context', 'vzf-share-part', 'vzf-share-level']);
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
    expect(level!.getAttribute('stroke')).toBe('var(--vzf-ink)');
    expect(SHARE_INK).toBe('var(--vzf-ink)');
    expect(num(level, 'stroke-width')).toBe(1);
  });

  it('known all: the solid part is the whole box', () => {
    const { part, level, num } = draw({ state: 'known', part: 4, total: 4 });
    expect(['x', 'y', 'width', 'height'].map((a) => num(part, a))).toEqual([10, 20, 30, 100]);
    expect(num(level, 'y1')).toBe(20);
  });

  it('known zero: the context alone — zero is known, and it is the whole drawing, to the letter', () => {
    const { group, context, part, level, hatch } = draw({ state: 'known', part: 0, total: 4 });
    expect(context!.getAttribute('class')).toBe('vzf-share-context');
    expect([part, level, hatch]).toEqual([null, null, null]);
    expect(group!.innerHTML).toBe('<rect class="vzf-share-context" x="10" y="20" width="30" height="100" rx="3" fill="#123456" fill-opacity="0.2" stroke="#123456" stroke-width="1" aria-hidden="true" style="pointer-events: none;"></rect>');
  });

  it('NOT KNOWN: the same context, and over it a HATCH in ink — a sign in the fill, none in the outline', () => {
    const zero = draw({ state: 'known', part: 0, total: 4 }).group!.innerHTML;
    cleanup();
    const { group, context, part, level, hatch } = draw({ state: 'unknown', total: 4 });
    expect([part, level]).toEqual([null, null]);
    // the context and its edge are those of a known zero: the outline says nothing about the part
    expect(context!.outerHTML).toBe(zero);
    expect(context!.hasAttribute('stroke-dasharray')).toBe(false);
    // the sign, by what it is: twenty-one straight ink lines, one unit thick, over the whole box
    expect(hatch!.tagName).toBe('path');
    expect([hatch!.getAttribute('stroke'), hatch!.getAttribute('stroke-width'), hatch!.getAttribute('fill'), hatch!.hasAttribute('stroke-dasharray')]).toEqual(['var(--vzf-ink)', '1', 'none', false]);
    expect(hatch!.getAttribute('d')!.match(/M/g)).toHaveLength(17);
    expect(hatch!.getAttribute('d')!.startsWith('M11,24.25L12.88,21M11,32.91L17.88,21M11,41.57L22.88,21')).toBe(true);
    expect(hatch!.getAttribute('d')!.endsWith('M31.3,119L39,105.66M36.3,119L39,114.32')).toBe(true);
    // …and it is the ONE difference from a known zero
    expect(group!.innerHTML).not.toBe(zero);
    expect(group!.innerHTML).toBe(zero + hatch!.outerHTML);
  });

  it('not known, on a total the chart could not size (a height that is not a number): no hatch to draw, and nothing throws', () => {
    const { hatch, part } = draw({ state: 'unknown', total: 'n/a' }, { ...BOX, height: Number.NaN });
    expect([hatch, part]).toEqual([null, null]);
  });

  it('WITH NO COLOUR TOKEN every stroke falls back to the text colour around the chart, not to none: the group carries it, and the solid part asks for no stroke', () => {
    const known = draw({ state: 'known', part: 1, total: 4 });
    expect(known.group!.getAttribute('stroke')).toBe('currentColor');
    expect(known.part!.getAttribute('stroke')).toBe('none');
    cleanup();
    const unknown = draw({ state: 'unknown', total: 4 });
    expect(unknown.group!.getAttribute('stroke')).toBe('currentColor');
    // every element that draws a line is a child of that group, so an undefined `var()` in its own stroke inherits it
    for (const el of [unknown.context, unknown.hatch, known.context, known.level]) expect(el!.parentElement!.getAttribute('class')).toBe('vzf-share');
  });

  it('A THIN MARK has no edge, so a known zero is never drawn as a full part: under 3 px wide or tall the context is the muted fill alone', () => {
    const paint = (box: typeof BOX, share: Share = { state: 'known', part: 0, total: 4 }): (string | null)[] => {
      const { context } = draw(share, box);
      const read = [context!.getAttribute('fill'), context!.getAttribute('fill-opacity'), context!.getAttribute('stroke')];
      cleanup();
      return read;
    };
    // room for an edge at 3 px each way; none under it, in either direction
    expect(paint({ ...BOX, width: 3, height: 3 })).toEqual(['#123456', '0.2', '#123456']);
    expect(paint({ ...BOX, width: 2.9 })).toEqual(['#123456', '0.2', 'none']);
    expect(paint({ ...BOX, height: 2.9 })).toEqual(['#123456', '0.2', 'none']);
    expect(paint({ ...BOX, width: 1 })).toEqual(['#123456', '0.2', 'none']);
    // "none" is written: an edge left unsaid would take the group's fallback stroke
    for (const share of [{ state: 'known', part: 4, total: 4 }, { state: 'unknown', total: 4 }] as const) expect(paint({ ...BOX, width: 1 }, share)[2]).toBe('none');
    // a bin 1 px wide: zero is the muted fill and nothing else; full is that and the solid part with its line; not known is that and its hatch
    const thin = { ...BOX, width: 1 };
    const zero = draw({ state: 'known', part: 0, total: 4 }, thin).group!.innerHTML;
    cleanup();
    expect(zero).toBe('<rect class="vzf-share-context" x="10" y="20" width="1" height="100" rx="3" fill="#123456" fill-opacity="0.2" stroke="none" stroke-width="1" aria-hidden="true" style="pointer-events: none;"></rect>');
    const full = draw({ state: 'known', part: 4, total: 4 }, thin);
    expect([full.num(full.part, 'width'), full.num(full.part, 'height'), full.part!.getAttribute('fill'), full.level === null]).toEqual([1, 100, '#123456', false]);
    cleanup();
    const unknown = draw({ state: 'unknown', total: 4 }, thin);
    expect(unknown.group!.innerHTML).toBe(zero + unknown.hatch!.outerHTML);
    expect(unknown.hatch!.getAttribute('d')).toBe('M10,25.98L11,24.25M10,34.64L11,32.91M10,43.3L11,41.57M10,51.96L11,50.23M10,60.62L11,58.89M10,69.28L11,67.55M10,77.94L11,76.21M10,86.6L11,84.87M10,95.26L11,93.53M10,103.92L11,102.19M10,112.58L11,110.85');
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
    for (const share of [{ state: 'known', part: 1, total: 4 }, { state: 'unknown', total: 4 }] as const) {
      const { group } = draw(share);
      expect(group!.getAttribute('aria-hidden')).toBe('true');
      expect(group!.children).toHaveLength(share.state === 'known' ? 3 : 2);
      for (const el of group!.children) {
        expect((el as SVGElement).style.pointerEvents).toBe('none');
        expect(el.getAttribute('aria-hidden')).toBe('true');
        expect(el.hasAttribute('role')).toBe(false);
        expect(el.hasAttribute('tabindex')).toBe(false);
      }
      cleanup();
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
