// @vitest-environment jsdom
/**
 * THE DRAWN STAGE on a jsdom page: what is on the layer after each call.
 *
 * | case                                   | on the page                                                      |
 * |----------------------------------------|------------------------------------------------------------------|
 * | made, never drawn                      | nothing: the layer is put on the page when it first draws         |
 * | the layer                              | `aria-hidden`, `inert`, `pointer-events: none`; a `.vzf` theme root |
 * | the arrow                              | at the point, with the label beside it; `data-at`                 |
 * | the band                               | the box; `data-pointer="dragging"`                                |
 * | a press                                | `data-pointer="pressed"`, `data-presses` counts; gone after `LINGER_MS` |
 * | a highlight                            | the box with a ring and its words; with no box, the words alone   |
 * | clear / remove                         | nothing shown / the layer off the page, back when it draws again  |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPointer, domStage, LINGER_MS } from './index.js';

afterEach(() => {
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const layerOf = (): HTMLElement => document.querySelector<HTMLElement>('.vzf-pointer')!;
const part = (name: string): HTMLElement => layerOf().querySelector<HTMLElement>(`.vzf-pointer-${name}`)!;
const shown = (): string[] => [...layerOf().children].filter((el) => !(el as HTMLElement).hidden).map((el) => el.className.replace('vzf-pointer-', ''));

describe('the layer', () => {
  it('is not on the page until it draws', () => {
    const stage = domStage();
    stage.clear();
    stage.label(null);
    stage.band(null);
    stage.arrow(null);
    expect(layerOf()).toBeNull();
    stage.arrow({ x: 1, y: 2 });
    expect(layerOf()).not.toBeNull();
  });

  it('never takes the person\'s pointer and is hidden from assistive technology; the arrow is not focusable', () => {
    domStage().arrow({ x: 1, y: 2 });
    const layer = layerOf();
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.hasAttribute('inert')).toBe(true);
    expect(layer.style.pointerEvents).toBe('none');
    expect(layer.className).toBe('vzf vzf-pointer');
    expect(part('arrow').querySelector('svg')!.getAttribute('focusable')).toBe('false');
    expect(layer.querySelectorAll('[tabindex], button, a, input')).toHaveLength(0);
  });

  it('is put in the container given, so it wears that theme', () => {
    const themed = document.createElement('div');
    themed.className = 'vzf';
    document.body.append(themed);
    domStage({ container: themed, document }).arrow({ x: 0, y: 0 });
    expect(layerOf().parentElement).toBe(themed);
  });
});

describe('what it draws', () => {
  it('the arrow at a point, the label beside it', () => {
    const stage = domStage();
    stage.label('here');
    stage.arrow({ x: 10, y: 20 });
    expect(shown()).toEqual(['arrow', 'label']);
    expect(part('arrow').style.transform).toBe('translate(10px, 20px)');
    expect(part('label').style.transform).toBe('translate(26px, 42px)');
    expect(part('label').textContent).toBe('here');
    expect(layerOf().dataset['at']).toBe('10.0,20.0');
    expect(layerOf().dataset['pointer']).toBe('moving');
    stage.label(null);
    stage.arrow(null);
    expect(shown()).toEqual([]);
    expect(layerOf().dataset['at']).toBeUndefined();
  });

  it('the band a drag grows', () => {
    const stage = domStage();
    stage.band({ left: 1, top: 2, width: 30, height: 40 });
    expect(shown()).toEqual(['band']);
    expect(part('band').style.width).toBe('30px');
    expect(part('band').style.height).toBe('40px');
    expect(layerOf().dataset['pointer']).toBe('dragging');
    // the arrow moving along a drag leaves it a drag
    stage.arrow({ x: 5, y: 5 });
    expect(layerOf().dataset['pointer']).toBe('dragging');
    stage.band(null);
    expect(shown()).toEqual(['arrow']);
  });

  it('a press is counted and taken away a moment later', () => {
    vi.useFakeTimers();
    const stage = domStage();
    stage.label('go');
    stage.press({ x: 5, y: 6 });
    stage.press({ x: 5, y: 6 });
    expect(layerOf().dataset['pointer']).toBe('pressed');
    expect(layerOf().dataset['presses']).toBe('2');
    expect(shown()).toEqual(['arrow', 'label']);
    vi.advanceTimersByTime(LINGER_MS - 1);
    expect(shown()).toEqual(['arrow', 'label']);
    vi.advanceTimersByTime(1);
    expect(shown()).toEqual([]);
    expect(layerOf().dataset['pointer']).toBe('idle');
  });

  it('a highlight rings the box with its words, alone in place of everything else; with no box, the words alone', () => {
    vi.useFakeTimers();
    const stage = domStage();
    stage.arrow({ x: 0, y: 0 });
    stage.highlight({ left: 10, top: 10, width: 20, height: 20 }, 'this one');
    expect(shown()).toEqual(['highlight', 'note']);
    expect(part('highlight').style.width).toBe('26px');
    expect(part('note').textContent).toBe('this one');
    expect(part('note').style.transform).toBe('translate(10px, 36px)');
    expect(layerOf().dataset['pointer']).toBe('highlighted');
    stage.highlight(null, 'no place');
    expect(shown()).toEqual(['note']);
    expect(part('note').hasAttribute('data-alone')).toBe(true);
    expect(part('note').style.transform).toBe('');
    stage.highlight({ left: 0, top: 0, width: 1, height: 1 }, 'again');
    expect(part('note').hasAttribute('data-alone')).toBe(false);
    vi.advanceTimersByTime(LINGER_MS);
    expect(shown()).toEqual([]);
  });

  it('clear takes everything away now, and no lingering timer brings anything back', () => {
    vi.useFakeTimers();
    const stage = domStage();
    stage.press({ x: 1, y: 1 });
    stage.clear();
    expect(shown()).toEqual([]);
    vi.advanceTimersByTime(LINGER_MS * 2);
    expect(shown()).toEqual([]);
  });

  it('remove takes the layer off the page; it comes back when it draws again', () => {
    const stage = domStage();
    stage.highlight(null, 'x');
    stage.remove();
    expect(layerOf()).toBeNull();
    stage.arrow({ x: 1, y: 1 });
    expect(layerOf()).not.toBeNull();
  });
});

describe('a pointer with every default', () => {
  it('draws on the page, finds on the page and, under reduced motion, highlights the place', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const button = document.createElement('button');
    button.dataset['step'] = 'back';
    button.getBoundingClientRect = () => ({ left: 10, top: 10, width: 20, height: 10 }) as DOMRect;
    document.body.append(button);
    document.elementFromPoint = () => button;
    const landed: string[] = [];
    const pointer = createPointer();
    // nothing is put on the page until the pointer first draws
    expect(layerOf()).toBeNull();
    const result = await pointer.play({ target: { on: 'element', selector: '[data-step="back"]' }, gesture: 'press', words: 'step back' }, (shown) => void landed.push(shown.status));
    expect(result.status).toBe('shown');
    expect(landed).toEqual(['shown']);
    expect(part('note').textContent).toBe('step back');
    // dispose takes the layer it made off the page; afterwards every call answers stopped and draws nothing
    pointer.dispose();
    expect(layerOf()).toBeNull();
    expect(await pointer.play({ target: { on: 'element', selector: '[data-step="back"]' }, gesture: 'press' }, () => void landed.push('late'))).toEqual({ status: 'stopped', says: 'The pointer is disposed: nothing was shown for the control "[data-step=\\"back\\"]", and nothing landed.', landed: false });
    expect(pointer.point({ target: { on: 'element', selector: '[data-step="back"]' }, gesture: 'press' }, 'look').status).toBe('stopped');
    expect((await pointer.wait({ target: { on: 'element', selector: '[data-step="back"]' }, gesture: 'press' }, 'wait')).status).toBe('stopped');
    pointer.clear();
    pointer.dispose();
    expect(layerOf()).toBeNull();
    expect(landed).toEqual(['shown']);
    delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    vi.unstubAllGlobals();
  });

  it('a stage the host hands in is the host\'s: dispose clears it and leaves it on the page', () => {
    const stage = domStage();
    const pointer = createPointer({ stage, where: () => ({ found: true, box: { left: 1, top: 1, width: 4, height: 4 }, from: { x: 3, y: 3 }, to: { x: 3, y: 3 } }) });
    pointer.point({ target: { on: 'element', selector: '#x' }, gesture: 'press' }, 'look');
    expect(layerOf()?.dataset['pointer']).toBe('highlighted');
    pointer.dispose();
    expect(layerOf()?.dataset['pointer']).toBe('idle');
    stage.remove();
  });

  it('a pointer whose stage was never made makes none to clear or dispose', () => {
    const pointer = createPointer({ where: () => ({ found: false, status: 'no-place', says: 'none' }) });
    pointer.clear();
    pointer.dispose();
    expect(layerOf()).toBeNull();
  });
});
