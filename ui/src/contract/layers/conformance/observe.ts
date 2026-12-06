import { layeredRenderer } from '../../renderers.js';
import { emptySelection } from '../../selection.js';
import { RENDERER_PROTOCOL_VERSION, type ChartEmission, type MountedRenderer, type RenderRow, type RendererCallbacks } from '../../types.js';
import type { LayerAdapter } from '../types.js';
import { spyOn, type SpyRecord } from './spy.js';
import type { LayerConformanceCase } from './types.js';

/** When an act was called: while the frame drew the layer, while a pointer hovered its marks, or on a click. */
export type Phase = 'draw' | 'hover' | 'click';

/** One call of an acting verb on the layer's callbacks (emit, navigate, reencodeRequest), and when. */
export interface Act {
  readonly verb: 'emit' | 'navigate' | 'reencodeRequest';
  readonly phase: Phase;
  readonly emission?: ChartEmission;
}

/** How many elements of the layer wear the shared hover owner's attribute. */
export interface HoverCount {
  readonly all: number;
  readonly some: number;
}

/** What one case looked like, drawn through the frame: the sentence it stands replaced by, or everything the laws read. */
export type Observation =
  | { readonly failed: string }
  | {
      readonly record: SpyRecord;
      readonly acts: readonly Act[];
      /** The mount's accessible name after the first draw, and after the update. */
      readonly names: readonly [string | null, string | null];
      /** The frame's warning list entries under this layer, after the first draw. */
      readonly listed: readonly string[];
      /** The `<g>`'s text after the first draw. */
      readonly text: string;
      /** Under the case's hover, then after it cleared. Absent when the case names no hover. */
      readonly hover?: readonly [HoverCount, HoverCount];
      /** The `<g>`'s markup after the update to the next rows, and in a fresh mount of those rows. */
      readonly markup: readonly [string, string];
    };

/** The rows the update draws: the case's own, or its rows without their last one. */
export function nextRowsOf(c: LayerConformanceCase): readonly RenderRow[] {
  return c.nextRows ?? c.rows.slice(0, -1);
}

const VIEW = 'conformance';

/** Let a framework's scheduled work land (two timer turns, the `runConformance` settle). */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
}

/** The element whose `data-layer` is this id: compared as text, so an id needs no escaping. */
function slotOf(el: Element, layerId: string): Element | undefined {
  return [...el.querySelectorAll('[data-layer]')].find((one) => one.getAttribute('data-layer') === layerId);
}

/** The sentence the layer (or the whole frame) stands replaced by, if it is not drawn. */
function failedSentence(el: Element, layerId: string): string | undefined {
  const failed = slotOf(el, layerId)?.querySelector('.vzf-layer-failed');
  // an element's text is never null; only a document's or a doctype's is
  if (failed) return failed.textContent!;
  return el.querySelector('.vzf-chart-refusal')?.textContent ?? undefined;
}

/** The frame's warning list entries under this layer: the sentence after the layer ids. */
function listedFor(el: Element, layerId: string): string[] {
  return [...el.querySelectorAll('.vzf-frame-warnings li')]
    .filter((li) => [...li.querySelectorAll('[data-warning-layer]')].some((span) => span.getAttribute('data-warning-layer') === layerId))
    .map((li) => li.textContent!.replace(/^.*? — /, ''));
}

function hoverCount(g: Element): HoverCount {
  return { all: g.querySelectorAll('[data-hovered="all"]').length, some: g.querySelectorAll('[data-hovered="some"]').length };
}

/** Pointer and focus events on one element, the way a reader hovers it: in, then out. */
function hoverOver(target: Element): void {
  for (const type of ['pointerover', 'pointerenter', 'mouseover', 'mouseenter', 'focusin', 'pointerout', 'pointerleave', 'mouseout', 'mouseleave', 'focusout']) {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  }
}

/** A frame of one layer, the case's, drawn with the spied adapter alone; `push` draws a state. */
function frameOf(adapter: LayerAdapter, c: LayerConformanceCase, onAct: (act: Omit<Act, 'phase'>) => void) {
  const el = document.createElement('div');
  document.body.append(el);
  const act = (verb: Act['verb']) => (emission?: ChartEmission) => onAct(emission === undefined ? { verb } : { verb, emission });
  // one bundle for the layer and the view: the frame has only this layer, so whatever speaks is it
  const bundle: RendererCallbacks = { emit: act('emit'), navigate: () => act('navigate')(), reencodeRequest: () => act('reencodeRequest')(), hover: () => {} };
  const mounted: MountedRenderer = layeredRenderer({ layers: { [c.name]: c.spec }, adapters: [adapter] }).mount(el, {
    protocolVersion: RENDERER_PROTOCOL_VERSION,
    viewId: VIEW,
    callbacks: bundle,
    layers: { [c.name]: bundle },
  });
  const push = (rows: readonly RenderRow[], hover: readonly string[] | null): string | undefined => {
    mounted.update({
      rows: [],
      encodings: {},
      selection: emptySelection(VIEW),
      hover,
      theme: {},
      size: { width: 480, height: 320 },
      layers: [{ layerId: c.name, table: c.name, rows, encodings: c.encodings }],
      ...(c.frame === undefined ? {} : { frame: c.frame }),
    });
    return failedSentence(el, c.name);
  };
  const close = (): void => {
    try {
      mounted.unmount();
    } finally {
      el.remove();
    }
  };
  return { el, push, close };
}

/** The `<g>`'s markup in a fresh frame of these rows, or the sentence that frame stands replaced by. */
function freshMarkup(adapter: LayerAdapter, c: LayerConformanceCase, rows: readonly RenderRow[]): string {
  const { adapter: spied, record } = spyOn(adapter);
  const frame = frameOf(spied, c, () => {});
  try {
    const failed = frame.push(rows, null);
    return failed ?? record.g!.innerHTML;
  } finally {
    frame.close();
  }
}

/**
 * ONE CASE, DRAWN THROUGH THE FRAME the library draws every layer with
 * (`layeredRenderer`), alone, and watched: the first draw, the case's hover
 * and its clearing, a pointer over every element, the update to the next
 * rows, a click on every element, and the frame's unmount. A fresh frame of
 * the next rows is drawn beside it, for its markup.
 */
export async function observe(adapter: LayerAdapter, c: LayerConformanceCase): Promise<Observation> {
  const { adapter: spied, record } = spyOn(adapter);
  let phase: Phase = 'draw';
  const acts: Act[] = [];
  const frame = frameOf(spied, c, (one) => acts.push({ ...one, phase }));
  const { el } = frame;
  try {
    const first = frame.push(c.rows, null);
    if (first !== undefined) return { failed: first };
    const g = record.g!;
    const nameOf = (): string | null => g.closest('svg')!.getAttribute('aria-label');
    const firstName = nameOf();
    const listed = listedFor(el, c.name);
    const text = g.textContent!;
    let hover: readonly [HoverCount, HoverCount] | undefined;
    if (c.hover !== undefined) {
      // a layer that fails under the hover or as it clears stays failed: the update below says so
      frame.push(c.rows, c.hover.keys);
      const during = hoverCount(g);
      frame.push(c.rows, null);
      hover = [during, hoverCount(g)];
    }
    phase = 'hover';
    for (const target of [...g.querySelectorAll('*')]) hoverOver(target);
    await settle();
    phase = 'draw';
    const next = nextRowsOf(c);
    const updated = frame.push(next, null);
    if (updated !== undefined) return { failed: updated };
    const markup = g.innerHTML;
    const nextName = nameOf();
    phase = 'click';
    for (const target of [...g.querySelectorAll('*')]) target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
    phase = 'draw';
    return { record, acts, names: [firstName, nextName], listed, text, ...(hover === undefined ? {} : { hover }), markup: [markup, freshMarkup(adapter, c, next)] };
  } finally {
    frame.close();
  }
}
