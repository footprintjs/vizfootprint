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
 * | dispose after any interrupt            | no layer on the page, after one dispose and after a second        |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { countingSignal, flush, handFrames } from './fakes.coverage.helpers.js';
import { createPointer, domStage, LINGER_MS, type Placement, type Spot } from './index.js';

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

  it('retires the drag preview before a committed filter can move the plot', () => {
    vi.useFakeTimers();
    const stage = domStage();
    stage.arrow({ x: 42, y: 40 });
    stage.band({ left: 10, top: 20, width: 32, height: 40 });
    expect(shown()).toContain('band');
    stage.press({ x: 42, y: 40 });
    expect(shown()).toEqual(['arrow']);
    expect(layerOf().dataset['presses']).toBe('1');
    vi.advanceTimersByTime(LINGER_MS);
    expect(shown()).toEqual([]);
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

describe('dispose after any interrupt, on the stage the pointer made', () => {
  type Act = 'press' | 'drag' | 'wait' | 'point';
  type Interrupt = 'abort' | 'clear' | 'dispose' | 'play' | 'wait' | 'point' | 'throws';
  const SPOT: Spot = { found: true, box: { left: 10, top: 10, width: 20, height: 10 }, from: { x: 12, y: 14 }, to: { x: 26, y: 14 } };

  /** One act on the pointer's own stage, with `interrupt` inside its `at`-th host call; answers whether that call was reached. */
  async function interruptAndDispose(act: Act, at: number, interrupt: Interrupt): Promise<{ readonly reached: boolean; readonly ports: readonly string[] }> {
    const frames = handFrames();
    const stop = countingSignal();
    const ports: string[] = [];
    let calls = 0;
    // every host call but the drawing (the stage is the pointer's own): each is counted, and the interrupt fires inside the `at`-th
    const host = <A extends unknown[], R>(name: string, call: (...args: A) => R) => (...args: A): R => {
      const out = call(...args);
      ports.push(name);
      if ((calls += 1) === at) fire();
      return out;
    };
    const pointer = createPointer({
      where: host('where', () => SPOT),
      frames: { now: host('now', () => frames.now()), request: host('request', (run: (deadline: number) => void) => host('cancel', frames.request(run))) },
      speed: host('speed', () => 'fast' as const),
      reducedMotion: host('reducedMotion', () => false),
      announce: host('announce', () => undefined),
    });
    const placement: Placement = { target: { on: 'element', selector: '#mine' }, gesture: act === 'drag' ? 'drag' : 'press', words: 'mine' };
    const other: Placement = { target: { on: 'element', selector: '#other' }, gesture: 'press' };
    // acts not yet answered: the scenario's, and any the interrupt begins
    let open = 0;
    const settle = (act: Promise<unknown>): void => {
      open += 1;
      void act.then(
        () => void (open -= 1),
        () => void (open -= 1),
      );
    };
    function fire(): void {
      if (interrupt === 'abort') stop.abort();
      else if (interrupt === 'clear') pointer.clear();
      else if (interrupt === 'dispose') pointer.dispose();
      else if (interrupt === 'play') settle(pointer.play(other, () => undefined));
      else if (interrupt === 'wait') settle(pointer.wait(other, 'other'));
      else if (interrupt === 'point') pointer.point(other, 'other');
      else throw new Error('a host call threw');
    }
    const acting: Promise<unknown> =
      act === 'wait' ? pointer.wait(placement, 'mine') : act === 'point' ? new Promise((answer) => answer(pointer.point(placement, 'mine'))) : pointer.play(placement, host('land', () => undefined), { signal: stop.signal });
    settle(acting);
    // frames are turned until every act has answered and none is asked for
    for (let i = 0; i < 400; i++) {
      await flush(12);
      if (frames.armed() > 0) {
        frames.advance(50);
        frames.runSlice();
      } else if (open === 0) break;
    }
    expect(open).toBe(0);
    pointer.dispose();
    const once = document.querySelector('.vzf-pointer') === null;
    pointer.dispose();
    const twice = document.querySelector('.vzf-pointer') === null;
    expect([once, twice]).toEqual([true, true]);
    return { reached: calls >= at, ports };
  }

  it.each([['press'], ['drag'], ['wait'], ['point']] as const)('%s: an interrupt of each kind inside each host call, the clock and the cancel included, leaves no layer once disposed, twice', async (act) => {
    const kinds: readonly Interrupt[] = act === 'press' || act === 'drag' ? ['abort', 'clear', 'dispose', 'play', 'wait', 'point', 'throws'] : ['clear', 'dispose', 'play', 'wait', 'point', 'throws'];
    const swept = new Set<string>();
    for (const interrupt of kinds) {
      for (let at = 1; ; at++) {
        const { reached, ports } = await interruptAndDispose(act, at, interrupt);
        if (!reached) break;
        swept.add(ports[at - 1]!);
      }
    }
    // the clock is among the calls swept wherever the act glides
    if (act !== 'point') expect(swept).toContain('now');
    expect(document.querySelector('.vzf-pointer')).toBeNull();
  });

  it('a dispose inside the clock read leaves no layer', async () => {
    const frames = handFrames();
    let disposeNow = false;
    const pointer = createPointer({
      where: () => SPOT,
      frames: {
        now: () => {
          if (disposeNow) pointer.dispose();
          return frames.now();
        },
        request: (run) => frames.request(run),
      },
      speed: () => 'fast',
      reducedMotion: () => false,
      announce: () => undefined,
    });
    const playing = pointer.play({ target: { on: 'element', selector: '#mine' }, gesture: 'press', words: 'mine' }, () => undefined);
    // the words are drawn: the layer is on the page
    expect(document.querySelector('.vzf-pointer')).not.toBeNull();
    disposeNow = true;
    frames.advance(50);
    frames.runSlice();
    expect((await playing).status).toBe('stopped');
    expect(document.querySelector('.vzf-pointer')).toBeNull();
    pointer.dispose();
    expect(document.querySelector('.vzf-pointer')).toBeNull();
  });
});

/** A page of this size, for one test. */
function onPage(width: number, height: number, run: () => void): void {
  const sizes = [vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width), vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(height)];
  try {
    run();
  } finally {
    for (const size of sizes) size.mockRestore();
  }
}

it('keeps the words beside the arrow inside the window: along the glide, and at the press', () => {
  const stage = domStage();
  stage.label(null);
  stage.arrow({ x: 10, y: 10 });
  const label = part('label');
  label.getBoundingClientRect = () => ({ width: 200, height: 24 } as DOMRect);
  onPage(390, 300, () => {
    stage.label('Change the x axis to "airport".');
    expect(label.style.transform).toBe('translate(26px, 32px)');
    // near the right edge the words stop at it, and the arrow goes on
    stage.arrow({ x: 360, y: 100 });
    expect(part('arrow').style.transform).toBe('translate(360px, 100px)');
    expect(label.style.transform).toBe('translate(182px, 122px)');
    // at the foot of the window they go above the arrow
    stage.press({ x: 360, y: 290 });
    expect(label.style.transform).toBe('translate(182px, 260px)');
  });
  stage.remove();
});

it('a highlight whose host asks for no fit starts its words at the mark, wherever the window ends', () => {
  const stage = domStage({ fitNote: false });
  stage.highlight(null, 'pending');
  part('note').getBoundingClientRect = () => ({ width: 140, height: 32 } as DOMRect);
  onPage(390, 200, () => {
    stage.highlight({ left: 330, top: 40, width: 40, height: 90 }, 'North');
    expect(part('note').style.transform).toBe('translate(330px, 136px)');
  });
  stage.remove();
});

it('keeps a highlight’s words below or above its mark and clear of the right edge', () => {
  const stage = domStage();
  stage.highlight(null, 'pending');
  const note = part('note');
  const height = vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(200);
  const width = vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(390);
  try {
    note.getBoundingClientRect = () => ({ width: 140, height: 32 } as DOMRect);
    stage.highlight({ left: 330, top: 40, width: 40, height: 90 }, 'North');
    expect(note.style.transform).toBe('translate(242px, 136px)');
    stage.highlight({ left: 20, top: 140, width: 40, height: 50 }, 'South');
    expect(note.style.transform).toBe('translate(20px, 102px)');
  } finally {
    height.mockRestore();
    width.mockRestore();
    stage.remove();
  }
});
