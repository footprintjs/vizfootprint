// @vitest-environment jsdom
/**
 * THE LAWS THE FRAME ENFORCES ON ANY ADAPTER (README "Laws").
 *
 * | case                                                           | before                                   | after                                                              |
 * |----------------------------------------------------------------|------------------------------------------|--------------------------------------------------------------------|
 * | a custom adapter's check / facts / describe / seriesKey throws | the renderer's mount threw               | that layer alone is its sentence, in place and in the warning list |
 * | … its mount throws                                             | the renderer's mount threw               | the same; the line beside it still draws                           |
 * | … its update throws                                            | the renderer's update threw              | the same, and the adapter is unmounted                             |
 * | … its unmount throws                                           | the renderer's unmount threw             | the frame unmounts                                                 |
 * | every layer fails                                              | —                                        | the frame is refused in the first one's sentence                   |
 * | a thrown value with no message / that cannot be read           | —                                        | said as such, never thrown again                                   |
 * | a first-party adapter spread under a new kind, log y and a 0   | a nested root, React warnings, note lost | drawn inline: no warning, the note in the frame's list             |
 * | … its mount wrapped by a consumer's adapter                    | the same                                 | through the frame's portal: no warning, the note in the list       |
 * | a first-party adapter mounted with no React around it          | the note drawn inside its chart          | the note handed to `context.report`                                |
 * | a custom layer reports warnings / clears them                  | (no way)                                 | listed in the frame's collection under it / gone                   |
 * | a layer's describe                                             | (none)                                   | the accessible name of its mount                                   |
 * | a describe that is empty, blank or not a string                | (none)                                   | that layer refused alone, in words                                 |
 * | facts naming a channel the layer does not bind                 | every layer's x axis blanked             | that layer refused alone; the frame's axis is the line's           |
 * | facts with no channels                                         | the renderer threw                       | that layer refused alone                                           |
 * | a custom adapter named `bar` on an independent y target        | skipped the check by its name            | checked, because its facts say its y is no count                   |
 * | a custom adapter named `line` over unfolded date strings       | the own-cell date note, by its name      | no note, because its facts say it does not read dates as text      |
 */
import { createHash } from 'node:crypto';
import { withoutBrushEdges } from '../../primitives/brushEdges.coverage.helpers.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptySelection } from '../selection.js';
import {
  defaultLayerAdapters,
  layeredRenderer,
  RENDERER_PROTOCOL_VERSION,
  type LayerAdapter,
  type LayerContext,
  type LayerFacts,
  type LayeredRendererOptions,
  type MarkDraw,
  type RendererCallbacks,
  type RenderLayer,
  type RenderState,
  type ResolvedChannel,
} from '../index.js';

const PAD = { l: 30, r: 10, t: 10, b: 30 };
const FACTS: LayerFacts = {
  channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: PAD,
  brush: false, point: true, highlight: false, emissionKinds: ['point'],
  ySide: 'either', brushScales: [], zeroGuideChannels: [], legendInBox: false, dateText: false, refusals: {},
};

type Hooks = Partial<Pick<LayerAdapter<{ readonly r: number }>, 'check' | 'facts' | 'describe' | 'seriesKey'>> & {
  readonly onMount?: (context: LayerContext) => void;
  readonly onUpdate?: (context: LayerContext) => void;
  readonly onUnmount?: () => void;
};

/** A plain-DOM ring layer whose hooks a case replaces; it counts its unmounts. */
function ring(kind: string, hooks: Hooks = {}): LayerAdapter<{ readonly r: number }> & { readonly unmounted: () => number } {
  let unmounted = 0;
  return {
    kind,
    unmounted: () => unmounted,
    check: hooks.check ?? (() => ({ spec: { r: 2 } })),
    facts: hooks.facts ?? (() => FACTS),
    describe: hooks.describe ?? ((_spec, rows) => `${String(rows.length)} rings`),
    ...(hooks.seriesKey === undefined ? {} : { seriesKey: hooks.seriesKey }),
    mount(g, _draw, _spec, context) {
      hooks.onMount?.(context);
      g.append(document.createElementNS('http://www.w3.org/2000/svg', 'circle'));
      return {
        update: () => hooks.onUpdate?.(context),
        unmount: () => {
          unmounted += 1;
          hooks.onUnmount?.();
        },
      };
    },
  };
}

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const shared = (domain: readonly [number, number], extra: Partial<ResolvedChannel> = {}): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain, ...extra }) as ResolvedChannel;
const RUN = { x: shared([0, 10]), y: shared([0, 10]) };
const RINGS: RenderLayer = { layerId: 'r', table: 't', rows: [{ x: 2, y: 3 }, { x: 8, y: 9 }], encodings: { x: 'x', y: 'y' } };
const LINE: RenderLayer = { layerId: 'l', table: 't', rows: [{ x: 0, y: 1 }, { x: 10, y: 5 }], encodings: { x: 'x', y: 'y' } };

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

function frameOf(options: LayeredRendererOptions, layers: readonly RenderLayer[], frame: Readonly<Record<string, ResolvedChannel>> = RUN) {
  const el = document.createElement('div');
  document.body.append(el);
  const mounted = layeredRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: Object.fromEntries(layers.map((l) => [l.layerId, callbacks()])) });
  const push = (next: readonly RenderLayer[]): void => mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers: next, frame } satisfies RenderState);
  push(layers);
  return { el, mounted, push };
}

const listed = (el: Element): string[] => [...el.querySelectorAll('.vzf-frame-warnings li')].map((li) => li.textContent ?? '');
const inPlace = (el: Element, layerId: string): string => el.querySelector(`[data-layer="${layerId}"] .vzf-layer-failed`)?.textContent ?? '';
const withLine = (adapter: LayerAdapter<never>) => ({ layers: { l: { kind: 'line' }, r: { kind: adapter.kind } }, adapters: [...defaultLayerAdapters, adapter] });
const boom = (): never => {
  throw new Error('boom');
};

describe('law 1: a throw in an adapter fails that layer alone', () => {
  it.each([
    { hook: 'check', adapter: () => ring('ring', { check: boom }) },
    { hook: 'facts', adapter: () => ring('ring', { facts: boom }) },
    { hook: 'describe', adapter: () => ring('ring', { describe: boom }) },
    { hook: 'seriesKey', adapter: () => ring('ring', { seriesKey: boom }) },
    { hook: 'mount', adapter: () => ring('ring', { onMount: boom }) },
  ])('its $hook: the sentence in its place and in the frame’s list; the line still draws', ({ hook, adapter }) => {
    const { el, mounted } = frameOf(withLine(adapter() as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    const sentence = `layer "r" is not drawn: the ring adapter's ${hook} threw "boom".`;
    expect(inPlace(el, 'r')).toBe(sentence);
    expect(listed(el)).toEqual([`r — ${sentence}`]); // the list names the layer it came from
    expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
    expect(el.querySelector('[data-layer="r"] circle')).toBeNull();
  });

  it('its check or facts throwing claims nothing, and building the renderer does not throw', () => {
    for (const adapter of [ring('ring', { check: boom }), ring('ring', { facts: boom })]) {
      const renderer = layeredRenderer(withLine(adapter as LayerAdapter<never>));
      expect(renderer.mount(document.createElement('div'), { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() }).hello.capabilities.emissionKinds).toEqual(['interval', 'match', 'point']);
    }
  });

  it('its update: the renderer’s update does not throw, the layer is its sentence, and the adapter is unmounted', () => {
    const adapter = ring('ring', { onUpdate: boom });
    const { el, mounted, push } = frameOf(withLine(adapter as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    expect(el.querySelector('[data-layer="r"] circle')).not.toBeNull();
    expect(() => push([LINE, { ...RINGS, rows: [{ x: 5, y: 5 }] }])).not.toThrow();
    expect(inPlace(el, 'r')).toBe('layer "r" is not drawn: the ring adapter\'s update threw "boom".');
    expect(listed(el)).toEqual([`r — ${inPlace(el, 'r')}`]);
    expect(adapter.unmounted()).toBe(1);
    push([LINE, RINGS]); // a failed layer is not asked again
    expect(adapter.unmounted()).toBe(1);
    expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
  });

  it('its unmount: the frame still unmounts', () => {
    const adapter = ring('ring', { onUnmount: boom });
    const { el, mounted } = frameOf(withLine(adapter as LayerAdapter<never>), [LINE, RINGS]);
    expect(() => mounted.unmount()).not.toThrow();
    expect(adapter.unmounted()).toBe(1);
    expect(el.childNodes).toHaveLength(0);
  });

  it('every layer failing refuses the frame in the first one’s sentence', () => {
    const { el, mounted } = frameOf({ layers: { r: { kind: 'ring' }, s: { kind: 'ring' } }, adapters: [ring('ring', { facts: boom })] }, [RINGS, { ...RINGS, layerId: 's' }]);
    cleanups.push(() => mounted.unmount());
    expect(el.querySelector('[data-layer]')).toBeNull();
    expect(el.querySelector('.vzf-chart-refusal[role="status"]')?.textContent).toBe('layer "r" is not drawn: the ring adapter\'s facts threw "boom".');
  });

  it.each([
    { thrown: new Error(''), said: 'with no message' },
    { thrown: 'a string', said: '"a string"' },
    { thrown: { toString: boom }, said: 'a value that cannot be read as text' },
  ])('says what was thrown without trusting it: $said', ({ thrown, said }) => {
    const { el, mounted } = frameOf(withLine(ring('ring', { facts: () => { throw thrown; } }) as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    expect(inPlace(el, 'r')).toBe(`layer "r" is not drawn: the ring adapter's facts threw ${said}.`);
  });
});

const lineAdapter = defaultLayerAdapters[0]!;
const LOG = { x: shared([0, 10]), y: shared([1, 10], { transform: 'log' }) };
const ZERO_LINE: RenderLayer = { ...LINE, rows: [{ x: 0, y: 0 }, { x: 5, y: 2 }, { x: 10, y: 5 }] };

describe('the bridge: no React root is made or unmounted while React renders', () => {
  it.each([
    { path: 'spread under a new kind (inline)', inline: true, adapter: { ...lineAdapter, kind: 'myline' } },
    { path: 'its mount wrapped by a consumer (the frame’s portal)', inline: false, adapter: { ...lineAdapter, kind: 'myline', mount: (g: SVGGElement, draw: MarkDraw, spec: never, context: LayerContext) => lineAdapter.mount(g, draw, spec, context) } },
  ])('a first-party line $path: no React warning, and its note in the frame’s list', ({ adapter, inline }) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { el, mounted, push } = frameOf({ layers: { l: { kind: 'myline' } }, adapters: [adapter as LayerAdapter<never>] }, [ZERO_LINE], LOG);
    push([{ ...ZERO_LINE, rows: [...ZERO_LINE.rows, { x: 7, y: 0 }] }]);
    expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
    // spread, it keeps the bridge's mount and is drawn inline, as the line itself is; wrapped, inside its mount's <g>
    expect(el.querySelector('[data-layer="l"] svg.vzf-layer-mount > g > svg.vzf-chart') !== null).toBe(!inline);
    expect(listed(el).join(' ')).toContain('not drawn');
    expect(el.querySelector('[data-layer="l"] .vzf-excluded-note')).toBeNull();
    mounted.unmount();
    expect(error).not.toHaveBeenCalled();
  });

  it('a first-party line mounted with no React around it hands its note to context.report, never draws it', () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    svg.append(g);
    document.body.append(svg);
    const report = vi.fn();
    const draw: MarkDraw = {
      viewId: 'v', rows: ZERO_LINE.rows, encodings: { x: 'x', y: 'y' }, selection: emptySelection('v'), hover: null, width: 300, height: 200,
      callbacks: callbacks(), domain: { x: [0, 10], y: [1, 10], transform: { y: 'log' } }, axes: true,
    };
    const layer = lineAdapter.mount(g, draw, { kind: 'line' } as never, { report });
    expect(report).toHaveBeenLastCalledWith([expect.stringContaining('not drawn')]);
    expect(g.querySelector('.vzf-excluded-note')).toBeNull();
    const first = report.mock.calls.length;
    layer.update({ ...draw, rows: [{ x: 1, y: 0 }, { x: 2, y: 3 }] });
    expect(report.mock.calls.length).toBe(first); // the same words are not said twice
    layer.update({ ...draw, rows: [{ x: 1, y: 2 }, { x: 2, y: 3 }] });
    expect(report).toHaveBeenLastCalledWith([]);
    layer.unmount();
  });
});

describe('law 2: a layer’s warnings go through the frame’s collection', () => {
  it('lists what a custom layer reports under it, replaces it with each report, and drops what it clears', () => {
    const said: (readonly string[])[] = [['two rings overlap'], ['one ring is hidden'], []];
    const adapter = ring('ring', { onMount: (c) => c.report(['two rings overlap', '', 3 as never]), onUpdate: (c) => c.report(said.shift()!) });
    const { el, mounted, push } = frameOf(withLine(adapter as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    expect(listed(el)).toEqual(['r — two rings overlap']);
    const next = (x: number): void => push([LINE, { ...RINGS, rows: [{ x, y: 5 }] }]);
    next(1);
    expect(listed(el)).toEqual(['r — two rings overlap']);
    next(2);
    expect(listed(el)).toEqual(['r — one ring is hidden']);
    next(3);
    expect(listed(el)).toEqual([]);
  });
});

describe('law 3: a layer in words', () => {
  it('names its mount by its describe', () => {
    const { el, mounted } = frameOf(withLine(ring('ring') as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    const mount = el.querySelector('[data-layer="r"] svg.vzf-layer-mount')!;
    expect([mount.getAttribute('role'), mount.getAttribute('aria-label')]).toEqual(['group', '2 rings']);
  });

  it.each(['', '   ', 42])('refuses a layer whose describe gives %j, alone', (words) => {
    const { el, mounted } = frameOf(withLine(ring('ring', { describe: () => words as string }) as LayerAdapter<never>), [LINE, RINGS]);
    cleanups.push(() => mounted.unmount());
    const sentence = 'layer "r" is not drawn: the ring adapter describes it in no words — its describe must give a sentence for a reader who cannot see the layer.';
    expect(inPlace(el, 'r')).toBe(sentence);
    expect(listed(el)).toEqual([`r — ${sentence}`]); // the list names the layer it came from
    expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
  });

  it('the library’s five describe their rows', () => {
    const rows = [{ x: 1 }, { x: 2 }];
    expect(defaultLayerAdapters.map((a) => a.describe({ kind: a.kind } as never, rows, {}))).toEqual(['a line over 2 rows', '2 bars', '2 points', '2 bins', '2 boxes']);
    expect(defaultLayerAdapters.map((a) => a.describe({ kind: a.kind } as never, rows.slice(1), {}))).toEqual(['a line over one row', 'one bar', 'one point', 'one bin', 'one box']);
    expect(defaultLayerAdapters[2]!.describe({ kind: 'point' } as never, [], {})).toBe('no points');
  });
});

describe('law 4: a layer contributes only the channels it binds', () => {
  const guideOf = (el: Element): string => el.querySelector('.vzf-frame-guide')?.outerHTML ?? '';
  const baseline = (): string => {
    const alone = frameOf({ layers: { l: { kind: 'line' }, r: { kind: 'ring' } }, adapters: [...defaultLayerAdapters, ring('ring')] }, [LINE, RINGS]);
    const guide = guideOf(alone.el);
    alone.mounted.unmount();
    return guide;
  };
  const refusedWith = (channels: LayerFacts['channels'], layer: RenderLayer = RINGS) => {
    const drawn = frameOf(withLine(ring('ring', { facts: () => ({ ...FACTS, channels }) }) as LayerAdapter<never>), [LINE, layer]);
    cleanups.push(() => drawn.mounted.unmount());
    return drawn;
  };

  it.each([
    // the reviewer's repro: it binds x, and names the bar's channel for it
    { name: 'category', said: 'layer "r" is not drawn: the ring adapter\'s facts put its x on channel "category", and the layer binds its x on "x" — name "x".' },
    { name: 'foo', said: 'layer "r" is not drawn: the ring adapter\'s facts put its x on channel "foo", and the layer binds its x on "x" — name "x".' },
  ])('refuses a layer that binds x but names "$name" for it, alone, and the frame keeps the line’s axes', ({ name, said }) => {
    const before = baseline();
    const { el } = refusedWith({ x: name, y: 'y' });
    expect(inPlace(el, 'r')).toBe(said);
    expect(listed(el)).toEqual([`r — ${said}`]);
    expect(guideOf(el)).toBe(before);
    expect(before).toContain('<text');
  });

  it('refuses a name of its own where the layer binds none of that axis’s channels, and a y it binds elsewhere', () => {
    const none = refusedWith({ x: 'foo', y: 'y' }, { ...RINGS, encodings: { y: 'y' } });
    expect(inPlace(none.el, 'r')).toBe('layer "r" is not drawn: the ring adapter\'s facts put its x on channel "foo", and the layer binds no "foo" — name a channel the layer binds, or "x" to leave it without one.');
    const y = refusedWith({ x: 'x', y: 'bar' });
    expect(inPlace(y.el, 'r')).toBe('layer "r" is not drawn: the ring adapter\'s facts put its y on channel "bar", and the layer binds its y on "y" — name "y".');
  });

  it('refuses facts with no channels', () => {
    const { el } = refusedWith(null as never);
    expect(inPlace(el, 'r')).toBe('layer "r" is not drawn: the ring adapter\'s facts name no channels for its axes — name the channels its x and y are bound on.');
  });

  describe('the library’s bar names the channel it binds', () => {
    const band = (domain: readonly string[]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'categorical', domain }) as ResolvedChannel;
    const LINE_ON_BANDS: RenderLayer = { layerId: 'l', table: 't', rows: [{ x: 'A', y: 1 }, { x: 'B', y: 3 }], encodings: { x: 'x', y: 'y' } };
    const bars = (encodings: Readonly<Record<string, string>>): RenderLayer => ({ layerId: 'b', table: 't', rows: [{ k: 'A', count: 2 }, { k: 'B', count: 4 }], encodings });
    const sha = (html: string): string => `${createHash('sha256').update(html).digest('hex').slice(0, 16)}:${String(html.length)}`;

    it('bound on category beside a line: drawn byte for byte as on main', () => {
      const { el, mounted } = frameOf({ layers: { b: { kind: 'bar' }, l: { kind: 'line' } } }, [bars({ category: 'k', y: 'count' }), LINE_ON_BANDS], { x: band(['A', 'B']), category: band(['A', 'B']), y: shared([0, 5]) });
      cleanups.push(() => mounted.unmount());
      // captured on main (cb8fdd5) with this exact input; the keyboard brush drawn since and the drags a chart says
      // it reads (`data-vzf-drag`) are removed, and the line's
      // root, which now holds its controls, is a group (with `role="img"` put back it is main's '60f67422d3f1b113:3768')
      for (const chart of el.querySelectorAll('[data-vzf-drag]')) chart.removeAttribute('data-vzf-drag');
      expect(sha(withoutBrushEdges(el))).toBe('d1500a32f1f8ef11:3770');
    });

    it('bound on x beside a line: its facts name x, so it draws on the line’s band with the axes the category bar has', () => {
      const onCategory = frameOf({ layers: { b: { kind: 'bar' }, l: { kind: 'line' } } }, [bars({ category: 'k', y: 'count' }), LINE_ON_BANDS], { x: band(['A', 'B']), category: band(['A', 'B']), y: shared([0, 5]) });
      const guide = guideOf(onCategory.el);
      const barsDrawn = onCategory.el.querySelector('[data-layer="b"]')!.innerHTML;
      onCategory.mounted.unmount();
      const { el, mounted } = frameOf({ layers: { b: { kind: 'bar' }, l: { kind: 'line' } } }, [bars({ x: 'k', y: 'count' }), LINE_ON_BANDS], { x: band(['A', 'B']), y: shared([0, 5]) });
      cleanups.push(() => mounted.unmount());
      expect(el.querySelector('.vzf-chart-refusal')).toBeNull();
      expect(guideOf(el)).toBe(guide);
      // the same bars, from the column bound on x (`k`), not a column named "category"
      expect(el.querySelector('[data-layer="b"]')!.innerHTML).toBe(barsDrawn);
      expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
      expect(defaultLayerAdapters[1]!.facts({ kind: 'bar' }, [], { x: 'k' }).channels).toEqual({ x: 'x', y: 'y' });
      expect(defaultLayerAdapters[1]!.facts({ kind: 'bar' }, [], { x: 'k', category: 'c' }).channels).toEqual({ x: 'category', y: 'y' });
    });
  });
});

describe('a custom adapter does not inherit a first-party kind’s behaviour by its name', () => {
  it('named bar, on an independent y target: checked, since its facts say its y is no count', () => {
    const target = { y: { mode: 'independent', guide: 'per-layer', target: { label: 'Limit', value: 1, layerId: 'b' } } as unknown as ResolvedChannel };
    const cold: RenderLayer = { layerId: 'b', table: 't', rows: [{ x: 1, y: 'cold' }], encodings: { x: 'x', y: 'y' } };
    const custom = frameOf({ layers: { b: { kind: 'bar' } }, adapters: [ring('bar')] }, [cold], target);
    cleanups.push(() => custom.mounted.unmount());
    expect(custom.el.querySelector('.vzf-chart-refusal')?.textContent).toBe('The y target on layer "b" needs numeric values in "y".');
    const library = frameOf({ layers: { b: { kind: 'bar' } } }, [{ ...cold, encodings: { category: 'x', y: 'y' } }], target);
    cleanups.push(() => library.mounted.unmount());
    expect(library.el.textContent).not.toContain('needs numeric values');
  });

  it('named line, over unfolded date strings: no own-cell date note, since its facts say it does not read dates as text', () => {
    const dates: RenderLayer = { layerId: 'l', table: 't', rows: ['2026-04-01T23:00:00-05:00', '2026-04-02T01:00:00Z', '2026-04-02T05:00:00Z'].map((x, i) => ({ x, y: i })), encodings: { x: 'x', y: 'y' } };
    const unfolded = { y: shared([0, 3]) };
    const labelOf = (el: Element): string => el.querySelector('[data-vzf="frame"]')?.getAttribute('aria-label') ?? '';
    const library = frameOf({ layers: { l: { kind: 'line' } } }, [dates], unfolded);
    cleanups.push(() => library.mounted.unmount());
    expect(labelOf(library.el)).toContain('text order that differs from time order');
    const custom = frameOf({ layers: { l: { kind: 'line' } }, adapters: [ring('line')] }, [dates], unfolded);
    cleanups.push(() => custom.mounted.unmount());
    expect(labelOf(custom.el)).not.toContain('text order');
    expect(custom.el.querySelector('.vzf-chart-refusal')).toBeNull();
  });
});
