// @vitest-environment jsdom
/**
 * THE PORT IS USABLE FROM OUTSIDE: a frame draws a layer the library did not write.
 *
 * The adapter below is a test fixture, not shipped: a dot layer in plain DOM,
 * no React, written only against the exported port (`LayerAdapter`,
 * `LayerFacts`, `MarkDraw`) and handed to `layeredRenderer` in its `adapters`.
 *
 * | case                                                   | today (4.10.0)                          | after                                              |
 * |--------------------------------------------------------|-----------------------------------------|----------------------------------------------------|
 * | a kind only a passed adapter draws                     | refused: "a dot owns its own frame"     | drawn by its adapter, in the `<g>` the frame gives |
 * | it beside a first-party line on one shared run         | (refused)                               | one frame, one guide; its pad joins the margin     |
 * | a new state                                            | —                                       | `update` with the new draw; mounted once           |
 * | the renderer unmounts                                  | —                                       | `unmount`                                          |
 * | a gesture on it                                        | —                                       | spoken through its layer's bundle                  |
 * | its capabilities                                       | —                                       | its facts join the frame's union                   |
 * | its `check` refuses the spec                           | —                                       | refused in its words, after the layer's name       |
 * | the same kind, list not passed                         | refused: owns its own frame             | the same sentence, the default list's kinds        |
 * | a first-party kind left out of a passed list           | —                                       | refused: no adapter in this list draws it          |
 * | a passed list of one / of none                         | —                                       | the sentence names the one kind / "no" marks       |
 * | a passed adapter for a first-party kind, real path     | the library's point                     | the passed adapter draws it (buildDashboard → store → frameFor) |
 * | a `VizFrame` layer of a kind it knows no margin for    | (not typed)                             | refused in words; with a pad, placed               |
 * | its facts declare values past the data (`extent`)      | (no such fact)                          | the shared span widens to hold them (law 4)        |
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent } from '@testing-library/dom';
import { render } from '@testing-library/react';
import { buildDashboard } from 'vizfootprint/def';
import { createSessionView, sessionSource } from '../../adapter/sessionView.js';
import { frameFor, type FrameRequest } from '../../adapter/frame.js';
import { VizFrame } from '../../charts/VizFrame.js';
import {
  defaultLayerAdapters,
  emptySelection,
  layeredRenderer,
  RENDERER_PROTOCOL_VERSION,
  type LayerAdapter,
  type LayerFacts,
  type LayeredRendererOptions,
  type MarkDraw,
  type RendererCallbacks,
  type RenderLayer,
  type RenderState,
  type ResolvedChannel,
} from '../index.js';

const SVG = 'http://www.w3.org/2000/svg';
const PAD = { l: 30, r: 10, t: 10, b: 30 };

/** What the dot fixture reads from its spec: its radius. */
interface DotSpec { readonly radius: number }

const DOT_FACTS: LayerFacts = {
  channels: { x: 'x', y: 'y' }, x: 'column', countY: false, pad: PAD,
  brush: false, point: true, highlight: false, emissionKinds: ['point'],
  ySide: 'either', brushScales: [], zeroGuideChannels: [], legendInBox: false, dateText: false, refusals: {},
};

/** A span the frame folded for this layer's axis, or the rows' own. */
const spanOf = (draw: MarkDraw, axis: 'x' | 'y'): readonly [number, number] => draw.domain[axis] ?? [0, 10];

/** The fixture: one `<circle>` per row, placed on the frame's spans, clicking speaks a point through the layer's own voice. */
function dotAdapter(kind = 'dot'): LayerAdapter<DotSpec> & { readonly calls: { mount: number; update: number; unmount: number; factsRows: number[] } } {
  const calls = { mount: 0, update: 0, unmount: 0, factsRows: [] as number[] };
  return {
    kind,
    calls,
    check(spec) {
      const radius = (spec as { readonly radius?: unknown }).radius ?? 3;
      return typeof radius === 'number' && radius > 0 ? { spec: { radius } } : { refused: `a dot's radius is a positive number, and ${String(radius)} is not one.` };
    },
    facts(_spec, rows) {
      calls.factsRows.push(rows.length);
      return DOT_FACTS;
    },
    describe: (spec, rows) => `${String(rows.length)} dots of radius ${String(spec.radius)}`,
    mount(g, draw, spec) {
      calls.mount += 1;
      const paint = (d: MarkDraw): void => {
        const [x0, x1] = spanOf(d, 'x');
        const [y0, y1] = spanOf(d, 'y');
        const [w, h] = [d.width - PAD.l - PAD.r, d.height - PAD.t - PAD.b];
        g.replaceChildren(...d.rows.map((row) => {
          const dot = document.createElementNS(SVG, 'circle');
          dot.setAttribute('class', 'dot');
          dot.setAttribute('cx', String(PAD.l + ((Number(row['x']) - x0) / (x1 - x0)) * w));
          dot.setAttribute('cy', String(PAD.t + h - ((Number(row['y']) - y0) / (y1 - y0)) * h));
          dot.setAttribute('r', String(spec.radius));
          dot.addEventListener('click', () => d.callbacks.emit({ rawValue: row['x'], encoding: { kind: 'point', field: d.encodings['x']! } }));
          return dot;
        }));
      };
      paint(draw);
      return {
        update(next) { calls.update += 1; paint(next); },
        unmount() { calls.unmount += 1; g.replaceChildren(); },
      };
    },
  };
}

const callbacks = (): RendererCallbacks => ({ emit: vi.fn(), hover: vi.fn(), reencodeRequest: vi.fn(), navigate: vi.fn() });
const shared = (domain: readonly [number, number]): ResolvedChannel => ({ mode: 'shared', basis: 'table', guide: 'merged', scale: 'quantitative', domain }) as ResolvedChannel;
const RUN = { x: shared([0, 10]), y: shared([0, 10]) };
const DOTS: RenderLayer = { layerId: 'd', table: 't', rows: [{ x: 2, y: 3 }, { x: 8, y: 9 }], encodings: { x: 'x', y: 'y' } };
const LINE: RenderLayer = { layerId: 'l', table: 't', rows: [{ x: 0, y: 1 }, { x: 10, y: 5 }], encodings: { x: 'x', y: 'y' } };

const cleanups: (() => void)[] = [];
afterEach(() => {
  cleanups.splice(0).forEach((f) => f());
  document.body.innerHTML = '';
});

function mount(options: LayeredRendererOptions, layers: readonly RenderLayer[], frame?: Readonly<Record<string, ResolvedChannel>>) {
  const el = document.createElement('div');
  document.body.append(el);
  const bundles = Object.fromEntries(layers.map((l) => [l.layerId, callbacks()]));
  const mounted = layeredRenderer(options).mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks(), layers: bundles });
  const push = (next: readonly RenderLayer[]): void => mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers: next, ...(frame === undefined ? {} : { frame }) } satisfies RenderState);
  push(layers);
  return { el, mounted, bundles, push };
}

const refusalOf = (el: Element): string => el.querySelector('.vzf-chart-refusal')?.textContent ?? '';
// the dot's options ride in the spec bag beside `kind`, as a value the host builds
const dotSpec = { kind: 'dot', radius: 4 };

describe('a layer the library did not write, drawn through the port', () => {
  it('is drawn by its adapter into the <g> the frame gives it, alone or beside a first-party line', () => {
    const dot = dotAdapter();
    const { el, mounted } = mount({ layers: { d: dotSpec, l: { kind: 'line' } }, adapters: [...defaultLayerAdapters, dot] }, [LINE, DOTS], RUN);
    expect(refusalOf(el)).toBe('');
    const layer = el.querySelector('[data-layer="d"]')!;
    const dots = [...layer.querySelectorAll('svg.vzf-layer-mount > g > circle.dot')];
    expect(dots.map((c) => c.getAttribute('r'))).toEqual(['4', '4']);
    // placed on the frame's spans: (2, 3) left of and below (8, 9)
    const [a, b] = dots.map((c) => [Number(c.getAttribute('cx')), Number(c.getAttribute('cy'))] as const);
    expect(a![0] < b![0] && a![1] > b![1]).toBe(true);
    // the line is the library's own, drawn as before, and the frame draws one guide for both
    expect(el.querySelector('[data-layer="l"] .vzf-line')).not.toBeNull();
    expect(el.querySelectorAll('.vzf-frame-guide')).toHaveLength(1);
    // the dot's box is the frame's plot box offset back by the pad its facts gave
    const box = layer as HTMLElement;
    const line = el.querySelector('[data-layer="l"]') as HTMLElement;
    expect(Number.parseFloat(box.style.left) + PAD.l).toBe(Number.parseFloat(line.style.left) + defaultLayerAdapters[0]!.facts({ kind: 'line' }, [], {}).pad.l);
    mounted.unmount();
  });

  it('is mounted once, updated with each new state, and unmounted with the frame', () => {
    const dot = dotAdapter();
    const { el, mounted, push } = mount({ layers: { d: dotSpec }, adapters: [dot] }, [DOTS], RUN);
    expect([dot.calls.mount, dot.calls.update, dot.calls.unmount]).toEqual([1, 0, 0]);
    push([{ ...DOTS, rows: [{ x: 5, y: 5 }] }]);
    expect([dot.calls.mount, dot.calls.update, dot.calls.unmount]).toEqual([1, 1, 0]);
    expect(el.querySelectorAll('circle.dot')).toHaveLength(1);
    mounted.unmount();
    expect([dot.calls.mount, dot.calls.update, dot.calls.unmount]).toEqual([1, 1, 1]);
  });

  it('speaks a gesture through its own layer’s bundle, never the view’s', () => {
    const { el, bundles, mounted } = mount({ layers: { d: dotSpec }, adapters: [dotAdapter()] }, [DOTS], RUN);
    cleanups.push(() => mounted.unmount());
    fireEvent.click(el.querySelector('circle.dot')!);
    expect(bundles['d']!.emit).toHaveBeenCalledWith({ rawValue: 2, encoding: { kind: 'point', field: 'x' } });
  });

  it('joins the frame’s capabilities through its facts, asked at mount with no rows, and asked with the layer’s rows on a draw', () => {
    const dot = dotAdapter();
    const renderer = layeredRenderer({ layers: { d: dotSpec }, adapters: [dot] });
    const el = document.createElement('div');
    const mounted = renderer.mount(el, { protocolVersion: RENDERER_PROTOCOL_VERSION, viewId: 'v', callbacks: callbacks() });
    cleanups.push(() => mounted.unmount());
    expect(mounted.hello.capabilities).toEqual({ canBrush: false, canPointSelect: true, canHighlight: false, canReencode: false, canPanZoom: false, emissionKinds: ['point'], canLayer: true });
    expect(dot.calls.factsRows).toEqual([0]);
    mounted.update({ rows: [], encodings: {}, selection: emptySelection('v'), hover: null, theme: {}, size: { width: 400, height: 300 }, layers: [DOTS], frame: RUN });
    expect(dot.calls.factsRows).toEqual([0, 2]);
  });

  it('is refused in its own words when its check refuses the spec, and claims nothing', () => {
    const bad = { kind: 'dot', radius: -1 };
    const { el, mounted } = mount({ layers: { d: bad }, adapters: [dotAdapter()] }, [DOTS], RUN);
    cleanups.push(() => mounted.unmount());
    expect(refusalOf(el)).toBe('layer "d": a dot\'s radius is a positive number, and -1 is not one.');
    expect(mounted.hello.capabilities.emissionKinds).toEqual([]);
  });
});

describe('law 4: what a layer adds to a shared scale', () => {
  it('a value its facts declare past the data widens the shared span, for every layer on it', () => {
    const reaching: ReturnType<typeof dotAdapter> = { ...dotAdapter(), facts: () => ({ ...DOT_FACTS, extent: [{ x: [20] }] }) };
    const plain = mount({ layers: { d: dotSpec, l: { kind: 'line' } }, adapters: [...defaultLayerAdapters, dotAdapter()] }, [LINE, DOTS], RUN);
    const wide = mount({ layers: { d: dotSpec, l: { kind: 'line' } }, adapters: [...defaultLayerAdapters, reaching] }, [LINE, DOTS], RUN);
    cleanups.push(() => plain.mounted.unmount(), () => wide.mounted.unmount());
    const cx = (el: Element): number => Number(el.querySelectorAll('circle.dot')[1]!.getAttribute('cx'));
    // the dot at x 8 stood near the right edge of 0…10; on 0…20 it stands left of the middle
    expect(cx(wide.el)).toBeLessThan(cx(plain.el));
    expect(wide.el.querySelector('[data-layer="l"]')!.innerHTML).not.toBe(plain.el.querySelector('[data-layer="l"]')!.innerHTML);
  });
});

describe('a kind no adapter in the list draws is refused in words', () => {
  it('with the default list: the 4.10.0 sentence', () => {
    const { el, mounted } = mount({ layers: { d: dotSpec } }, [DOTS], RUN);
    cleanups.push(() => mounted.unmount());
    expect(refusalOf(el)).toBe('layer "d": a dot owns its own frame — a frame draws line, bar, point, histogram and boxplot marks. Draw it on a frame of its own.');
  });

  it('a first-party kind left out of a passed list is told to pass its adapter, and following that draws', () => {
    const { el, mounted } = mount({ layers: { l: { kind: 'line' } }, adapters: [dotAdapter()] }, [LINE], RUN);
    cleanups.push(() => mounted.unmount());
    expect(refusalOf(el)).toBe('layer "l": no adapter in this frame\'s list draws a line — it draws dot marks. Pass the line adapter in this renderer\'s `adapters` option, or draw it on a frame of its own.');
    const followed = mount({ layers: { l: { kind: 'line' } }, adapters: [dotAdapter(), ...defaultLayerAdapters] }, [LINE], RUN);
    cleanups.push(() => followed.mounted.unmount());
    expect(refusalOf(followed.el)).toBe('');
    expect(followed.el.querySelector('.vzf-line')).not.toBeNull();
  });

  it('names the kinds of the list it was given: none, or several', () => {
    const none = mount({ layers: { l: { kind: 'line' } }, adapters: [] }, [LINE], RUN);
    cleanups.push(() => none.mounted.unmount());
    expect(refusalOf(none.el)).toContain('it draws no marks');
    const several = mount({ layers: { m: { kind: 'map' } }, adapters: [dotAdapter(), dotAdapter('star')] }, [{ ...DOTS, layerId: 'm' }], RUN);
    cleanups.push(() => several.mounted.unmount());
    expect(refusalOf(several.el)).toBe('layer "m": a map owns its own frame — a frame draws dot and star marks. Draw it on a frame of its own.');
  });
});

describe('a passed adapter for a first-party kind, through the real path', () => {
  it.each([true, false])('draws the definition’s point layer with the host’s adapter (typed columns: %s)', async (typed) => {
    const rows = [{ x: 1, y: 3 }, { x: 4, y: 7 }];
    const session = buildDashboard({
      meta: { title: 'Dots' }, defaultTable: 'data', data: { data: { rows, ...(typed ? { columns: { x: { type: 'number' as const }, y: { type: 'number' as const } } } : {}) } },
      actors: { v: { actor: 'user', label: 'Dots' } },
      encodings: [{ viewId: 'v', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' }, frame: { x: { mode: 'shared' }, y: { mode: 'shared' } }, layers: [{ layerId: 'p', table: 'data', chartKind: 'point', channels: ['x', 'y'], initial: { x: 'x', y: 'y' } }] }],
    }).createSession({ as: 'user' });
    const store = createSessionView(sessionSource(session), { as: 'user' });
    cleanups.push(() => store.dispose());
    await store.refresh();
    const state = store.getState();
    const layer = { layerId: 'p', table: 'data', chartKind: 'point', channels: ['x', 'y'], rows, encodings: { x: 'x', y: 'y' } };
    const folded = await frameFor(session, { viewId: 'v', columns: state.columns as FrameRequest['columns'], frame: state.views[0]!.frame!, layers: [layer] });
    const point = dotAdapter('point');
    const { el, mounted } = mount({ layers: { p: { kind: 'point', radius: 2 } as never }, adapters: [point, ...defaultLayerAdapters] }, [{ layerId: 'p', table: 'data', rows, encodings: { x: 'x', y: 'y' } }], folded);
    cleanups.push(() => mounted.unmount());
    expect(refusalOf(el)).toBe('');
    expect(el.querySelectorAll('circle.dot')).toHaveLength(2);
    expect(el.querySelector('.vzf-scatter')).toBeNull();
    expect(point.calls.mount).toBe(1);
  });
});

describe('VizFrame and a mark it keeps no margin for', () => {
  const layer = { layerId: 'd', kind: 'dot', render: () => <svg className="drawn" /> };
  it('refuses a layer of a kind it does not know that gives no pad', () => {
    const { container } = render(<VizFrame layers={[layer]} />);
    expect(container.textContent).toBe('layer "d" is a dot, a mark this frame keeps no margin for — give the layer its pad.');
    expect(container.querySelector('.drawn')).toBeNull();
  });

  it('places it once it gives its pad', () => {
    const { container } = render(<VizFrame layers={[{ ...layer, pad: PAD, countY: true }]} />);
    expect(container.querySelector('.vzf-chart-refusal')).toBeNull();
    expect(container.querySelector('[data-layer="d"] .drawn')).not.toBeNull();
  });
});
