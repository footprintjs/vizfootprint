import { layeredRenderer } from '../../renderers.js';
import { emptySelection } from '../../selection.js';
import { RENDERER_PROTOCOL_VERSION, type ChartEmission, type MountedRenderer, type RenderRow, type RendererCallbacks } from '../../types.js';
import type { LayerAdapter } from '../types.js';
import { spyOn, type Deferred, type Spy, type SpyRecord } from './spy.js';
import { emissionOf, type EmissionRead } from './values.js';
import type { LayerConformanceCase } from './types.js';

/** When an act was called: while the frame drew the layer, while a pointer hovered its marks, on a click, or as it was unmounted. */
export type Phase = 'draw' | 'hover' | 'click' | 'unmount';

/** One call of an acting verb on the layer's callbacks (emit, navigate, reencodeRequest), when, and from what deferred work. */
export interface Act {
  readonly verb: 'emit' | 'navigate' | 'reencodeRequest';
  readonly phase: Phase;
  readonly emission?: EmissionRead;
  /** The timer, interval or animation frame it set in that phase which made the act, if one did. */
  readonly from?: Deferred['what'];
  /** Made outside every watched call (a promise settling, a timer set outside the check's watch): no phase can be tied to it. */
  readonly untied?: true;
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
      /** The mount's accessible name after the first draw, and after the update (absent when the update failed). */
      readonly names: readonly [string | null, (string | null)?];
      /** The frame's warning list entries under this layer, after the first draw. */
      readonly listed: readonly string[];
      /** The `<g>`'s text after the first draw. */
      readonly text: string;
      /** Under the case's hover, then after it cleared. Absent when the case names no hover, or the layer failed under it. */
      readonly hover?: readonly [HoverCount, HoverCount];
      /** The sentence the layer stands replaced by once a later draw (under the hover, as it cleared, or the update) failed it. */
      readonly updated?: string;
      /** The `<g>`'s markup after the update to the next rows, and in a fresh mount of those rows. Absent when the update failed. */
      readonly markup?: readonly [string, string];
    };

/** The rows the update draws: the case's own, or its rows without their last one. */
export function nextRowsOf(c: LayerConformanceCase): readonly RenderRow[] {
  return c.nextRows ?? c.rows.slice(0, -1);
}

const VIEW = 'conformance';

/**
 * One turn of the event loop that no faked timer can hold: a message through
 * a channel. A caller's test may fake `setTimeout` (`vi.useFakeTimers()`), so
 * the check never waits on the page's timers.
 */
function turn(): Promise<void> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

/** Let promises and a framework's scheduled work land (two turns, the `runConformance` settle), whatever the page did to its timers. */
async function settle(): Promise<void> {
  await turn();
  await turn();
}

/** How many rounds of deferred work one phase runs before it moves on: work that keeps setting more is left pending, and said at unmount. */
const ROUNDS = 20;

/**
 * Ends a phase: lets promises and a framework's scheduled work land, then runs
 * every timer and frame the adapter set (whatever its delay), and again for
 * what those set, so an act it deferred is seen in the phase that set it up.
 */
async function finish(spy: Spy): Promise<void> {
  for (let round = 0; round < ROUNDS; round += 1) {
    await settle();
    if (spy.runDue() === 0) return;
  }
  await settle();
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

const pointer = (type: string, bubbles: boolean): Event => new MouseEvent(type, { bubbles, cancelable: bubbles });
const focus = (type: string, bubbles: boolean): Event => new FocusEvent(type, { bubbles });

/** A reader's hover over one element, as a browser fires it: over and enter, a move, focus; then out, leave, blur. */
function hoverOver(target: Element): void {
  const events = [
    pointer('pointerover', true), pointer('pointerenter', false), pointer('mouseover', true), pointer('mouseenter', false),
    pointer('pointermove', true), pointer('mousemove', true), focus('focusin', true), focus('focus', false),
    pointer('pointerout', true), pointer('pointerleave', false), pointer('mouseout', true), pointer('mouseleave', false),
    focus('focusout', true), focus('blur', false),
  ];
  for (const event of events) target.dispatchEvent(event);
}

/** A reader's click on one element, as a browser fires it: down, up, click. */
function clickOn(target: Element): void {
  for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) target.dispatchEvent(pointer(type, true));
}

/** A frame of one layer, the case's, drawn with the spied adapter alone; `push` draws a state. */
function frameOf(adapter: LayerAdapter, c: LayerConformanceCase, onAct: (act: Omit<Act, 'phase' | 'from'>) => void) {
  const el = document.createElement('div');
  document.body.append(el);
  const act = (verb: Act['verb']) => (emission?: ChartEmission) => onAct(verb === 'emit' ? { verb, emission: emissionOf(emission) } : { verb });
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
  const spy = spyOn(adapter);
  const frame = frameOf(spy.adapter, c, () => {});
  try {
    const failed = frame.push(rows, null);
    return failed ?? spy.record.g!.innerHTML;
  } finally {
    frame.close();
    spy.stop();
  }
}

/**
 * ONE CASE, DRAWN THROUGH THE FRAME the library draws every layer with
 * (`layeredRenderer`), alone, and watched, phase by phase: the first draw,
 * the case's hover and its clearing; a reader's hover over every element;
 * the update to the next rows; a reader's click on every element; the
 * frame's unmount. Each phase ends by running what the adapter deferred in
 * it (`finish`). A fresh frame of the next rows is drawn beside it, for its
 * markup.
 */
export async function observe(adapter: LayerAdapter, c: LayerConformanceCase): Promise<Observation> {
  const spy = spyOn(adapter);
  const { record } = spy;
  let phase: Phase = 'draw';
  const acts: Act[] = [];
  // an act is tied to a phase only when a watched call made it; anything else came from work the check did not see begin
  const frame = frameOf(spy.adapter, c, (one) => acts.push({ ...one, phase, ...(!spy.watching() ? { untied: true as const } : record.running === null ? {} : { from: record.running }) }));
  const { el } = frame;
  let closed = false;
  try {
    const first = frame.push(c.rows, null);
    await finish(spy);
    if (first !== undefined) return { failed: first };
    const g = record.g!;
    const nameOf = (): string | null => g.closest('svg')!.getAttribute('aria-label');
    const firstName = nameOf();
    const listed = listedFor(el, c.name);
    const text = g.textContent!;
    let hover: readonly [HoverCount, HoverCount] | undefined;
    // the sentence a layer that drew stands replaced by once a later draw failed it: it stays failed
    let lost: string | undefined;
    if (c.hover !== undefined) {
      lost = frame.push(c.rows, c.hover.keys);
      await finish(spy);
      const during = hoverCount(g);
      lost ??= frame.push(c.rows, null);
      await finish(spy);
      if (lost === undefined) hover = [during, hoverCount(g)];
    }
    phase = 'hover';
    spy.watch(() => {
      for (const target of [...g.querySelectorAll('*')]) hoverOver(target);
    });
    await finish(spy);
    phase = 'draw';
    const next = nextRowsOf(c);
    const updated = lost ?? frame.push(next, null);
    await finish(spy);
    let drawn: { readonly markup: string; readonly name: string | null } | undefined;
    if (updated === undefined) {
      drawn = { markup: g.innerHTML, name: nameOf() };
      phase = 'click';
      spy.watch(() => {
        for (const target of [...g.querySelectorAll('*')]) clickOn(target);
      });
      await finish(spy);
    }
    phase = 'unmount';
    closed = true;
    frame.close();
    await finish(spy);
    const seen = { record, acts, listed, text, ...(hover === undefined ? {} : { hover }) };
    if (drawn === undefined) return { ...seen, names: [firstName], updated: updated! };
    return { ...seen, names: [firstName, drawn.name], markup: [drawn.markup, freshMarkup(adapter, c, next)] };
  } finally {
    if (!closed) frame.close();
    spy.stop();
  }
}
