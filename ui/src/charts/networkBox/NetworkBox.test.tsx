// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NetworkBox, type BoxState } from './NetworkBox.js';
import { boxDrawing } from './drawing.js';
import { boxSize } from './size.js';
import { TONES, type BoxTexts } from './texts.js';

const size = boxSize({ subtitle: 'what', status: 'state', tone: 'health' });
const OVEN: BoxTexts = { name: 'Oven', subtitle: 'stone, with two doors and a clock', status: 'stopped', tone: 'bad', badge: '3' };
function drawn(texts = OVEN, state: BoxState = {}, at = size): Element {
  const host = document.createElement('div');
  host.innerHTML = `<svg>${renderToStaticMarkup(<NetworkBox texts={texts} size={at} x={200} y={100} {...state} />)}</svg>`;
  return host.querySelector('g')!;
}
const texts = (box: Element) => [...box.querySelectorAll('text')].map((t) => [t.className.baseVal, t.textContent, Number(t.getAttribute('x')), Number(t.getAttribute('y')), Number(t.getAttribute('font-size'))]);

describe('one box, drawn', () => {
  it('stands around its middle, from left to right on any page', () => {
    const box = drawn();
    expect(box.getAttribute('transform')).toBe(`translate(${200 - size.width / 2},${100 - size.height / 2})`);
    expect(box.getAttribute('direction')).toBe('ltr');
  });

  it('writes every line where the drawing says, in the size the room was counted for', () => {
    for (const textScale of [1, 1.5]) {
      const at = boxSize({ subtitle: 'what', status: 'state' }, { textScale });
      const { name, subtitle, status, badge, sign } = boxDrawing(OVEN, at);
      const small = 10 * textScale;
      const box = drawn(OVEN, {}, at);
      expect(texts(box)).toEqual([
        ['vzf-net-box-name', name.text, name.x, name.y, 12 * textScale],
        ...subtitle.map((line) => ['vzf-net-box-subtitle', line.text, line.x, line.y, small]),
        ['vzf-net-box-status', status!.text, status!.x, status!.y, small],
        ['vzf-net-box-badge', badge!.text, badge!.x, badge!.y, small],
      ]);
      const pill = box.querySelector('.vzf-net-box-pill')!;
      expect(['x', 'y', 'width', 'height'].map((side) => Number(pill.getAttribute(side)))).toEqual([badge!.pill.x, badge!.pill.y, badge!.pill.width, badge!.pill.height]);
      expect(box.querySelector('.vzf-net-box-sign')!.getAttribute('transform')).toBe(`translate(${sign!.x},${sign!.y}) scale(${textScale})`);
    }
  });

  it('draws nothing for what a box does not say', () => {
    const box = drawn({ name: 'Oven' });
    expect(texts(box)).toHaveLength(1);
    expect(box.querySelectorAll('rect')).toHaveLength(1);
    expect(box.querySelectorAll('path')).toHaveLength(0);
  });

  it('gives each tone a sign with an outline and a mark of its own', () => {
    const shapes = TONES.map((tone) => {
      const sign = drawn({ name: 'Oven', status: 'x', tone }).querySelector(`.vzf-tone-${tone}`)!;
      return [...sign.querySelectorAll('path')].map((path) => path.getAttribute('d'));
    });
    expect(new Set(shapes.flat()).size).toBe(6);
  });

  it('wears its state on the border, which stays inside the box', () => {
    const look = (state: BoxState) => {
      const box = drawn(OVEN, state);
      const ground = box.querySelector('.vzf-net-box-ground')!;
      const [x, width, y, height, stroke] = ['x', 'width', 'y', 'height', 'stroke-width'].map((name) => Number(ground.getAttribute(name))) as [number, number, number, number, number];
      expect([x - stroke / 2, y - stroke / 2, x + width + stroke / 2, y + height + stroke / 2]).toEqual([0, 0, size.width, size.height]);
      return [box.getAttribute('class'), stroke];
    };
    expect(look({})).toEqual(['vzf-net-box', 1]);
    expect(look({ chosen: 'selected' })).toEqual(['vzf-net-box vzf-selected', 2]);
    expect(look({ chosen: 'excluded' })).toEqual(['vzf-net-box vzf-excluded', 2]);
    expect(look({ focused: true })).toEqual(['vzf-net-box vzf-focused', 2]);
    expect(look({ dimmed: true })).toEqual(['vzf-net-box vzf-dim', 1]);
    expect(look({ chosen: 'selected', focused: true, dimmed: true })).toEqual(['vzf-net-box vzf-selected vzf-focused vzf-dim', 2]);
  });

  it('is SVG and nothing else', () => {
    expect(new Set([...drawn().querySelectorAll('*')].map((el) => el.tagName))).toEqual(new Set(['rect', 'text', 'g', 'path']));
  });
});
