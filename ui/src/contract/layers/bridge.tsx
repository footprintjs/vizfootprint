import { useMemo, useRef, useState, type JSX } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Registry } from '../../chartContext/useChartDescription.js';
import { LayerWarnings, WarningLayer } from '../../charts/frameWarnings/markWarnings.js';
import type { Publish } from '../../charts/frameWarnings/reports.js';
import type { MarkDraw } from '../markDraw.js';
import { layerThrew } from './failure.js';
import { useLayerSummary } from './summary.js';
import type { LayerAdapter, LayerContext, LayerMount } from './types.js';
import { useIsomorphicLayoutEffect } from '../../primitives/useIsomorphicLayoutEffect.js';

/** A React mark over the one draw every first-party kind is drawn from (`barMark`, `lineMark`, …). */
export type ReactMark<Spec> = (draw: MarkDraw, spec: Spec, includeValues: boolean) => JSX.Element;

/** Everything an adapter answers, except `mount`: the bridge builds that from the React mark. */
export type ReactLayerSpec<Spec> = Omit<LayerAdapter<Spec>, 'mount'> & { readonly mark: ReactMark<Spec> };

/**
 * The React mark behind each `mount` this bridge built, keyed by the mount
 * itself: an adapter spread into a new one (`{ ...lineLayer, kind: 'myline' }`)
 * keeps it, and one that brings its own `mount` does not. A frame drawing such
 * a layer renders the mark INLINE, in its own React tree, so the markup is the
 * mark's own, byte for byte, and the layer joins the frame's contexts (its
 * warning collection, its legend actions) the way it always did.
 */
const REACT_MARKS = new WeakMap<LayerAdapter<never>['mount'], ReactMark<never>>();

/**
 * A React frame's offer to a React mark that reached it through a `mount` of
 * its own (one wrapped by a consumer's adapter): render it here, through a
 * portal into the `<g>`, rather than in a second React root. Private to this
 * file: the frame puts it on the context it hands every mount, and only the
 * bridge's mount reads it.
 */
const REACT_HOST = Symbol('vizfootprint.layerHost');
interface ReactHost {
  show(element: JSX.Element | null): void;
}
type HostedContext = LayerContext & { readonly [REACT_HOST]?: ReactHost };

/**
 * A mark's warnings, as the warning collection would gather them, handed to a
 * mount's `report` instead: one list over every report the mark's tree made.
 */
function reporter(context: LayerContext): Publish {
  const reports = new Map<string, readonly string[]>();
  let last = '[]';
  return (source, report) => {
    if (report === undefined) reports.delete(source);
    else reports.set(source, report.warnings.map((warning) => warning.text));
    const all = [...reports.values()].flat();
    const said = JSON.stringify(all);
    if (said === last) return;
    last = said;
    context.report(all);
  };
}

/**
 * THE BRIDGE, BOTH WAYS, one owner. A React mark becomes a framework-free
 * adapter ({@link reactLayer}), and a frame draws any adapter
 * ({@link layerElement}). Which path a layer takes is decided here, and no
 * React root is ever created or unmounted while React is rendering:
 *
 * - a frame draws a bridged mark inline (`layerElement`);
 * - a bridged `mount` handed a React frame's context renders through that
 *   frame's portal into the `<g>`;
 * - a bridged `mount` called with no React around it (plain DOM) renders the
 *   mark into the `<g>` through a React root of its own, synchronously, and
 *   reports its warnings through `context.report`.
 */
export function reactLayer<Spec>(spec: ReactLayerSpec<Spec>): LayerAdapter<Spec> {
  const { mark, ...answers } = spec;
  const mount: LayerAdapter<Spec>['mount'] = (g, draw, given, context) => {
    const host = (context as HostedContext)[REACT_HOST];
    const render = (next: MarkDraw) => mark(next, given, context.includeValues !== false);
    if (host !== undefined) {
      host.show(render(draw));
      return { update: (next) => host.show(render(next)), unmount: () => host.show(null) };
    }
    const root = createRoot(g);
    const owner = { layer: 'layer', publish: reporter(context) };
    // synchronous, as the whole-chart bridge renders: the caller's next line sees the drawn layer
    const paint = (next: MarkDraw): void => flushSync(() => root.render(<WarningLayer.Provider value={owner}>{render(next)}</WarningLayer.Provider>));
    paint(draw);
    return { update: paint, unmount: () => root.unmount() };
  };
  REACT_MARKS.set(mount as LayerAdapter<never>['mount'], mark as ReactMark<never>);
  return { ...answers, mount };
}

/** The layer a frame draws, beside its adapter and spec: its id and its words. */
export interface LayerSlot {
  readonly layerId: string;
  readonly kind: string;
  /** Its `describe`, the accessible name of its mount. */
  readonly description: string;
}

/** One layer as the frame draws it: the adapter's React mark inline where its `mount` is the bridge's, its own `mount` otherwise. */
export function layerElement<Spec>(adapter: LayerAdapter<Spec>, spec: Spec, draw: MarkDraw, slot: LayerSlot): JSX.Element {
  const mark = REACT_MARKS.get(adapter.mount as LayerAdapter<never>['mount']) as ReactMark<Spec> | undefined;
  if (!mark) return <MountedLayer adapter={adapter} spec={spec} draw={draw} slot={slot} />;
  // Inline marks bypass mount. Apply the same dashboard policy as the mounted layer.
  return <Registry.Consumer>{store => mark(draw, spec, store?.options.includeValues !== false)}</Registry.Consumer>;
}

/** A layer that is not drawn: its sentence in its place, and the same sentence in the frame's warning collection. */
export function FailedLayer({ sentence }: { readonly sentence: string }): JSX.Element {
  return (
    <>
      <LayerWarnings texts={[sentence]} />
      <p className="vzf-chart-refusal vzf-layer-failed">{sentence}</p>
    </>
  );
}

const NONE: readonly string[] = Object.freeze([]);
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((text, i) => text === b[i]);

type MountedProps<Spec> = { readonly adapter: LayerAdapter<Spec>; readonly spec: Spec; readonly draw: MarkDraw; readonly slot: LayerSlot };

/**
 * A LAYER DRAWN THROUGH ITS OWN `mount` IN A REACT FRAME, or the sentence it
 * stands replaced by once its `mount` or `update` threw: that layer alone
 * (`FailedLayer`); the frame and every other layer keep drawing.
 */
function MountedLayer<Spec>(props: MountedProps<Spec>): JSX.Element {
  const [failed, setFailed] = useState<string | null>(null);
  if (failed !== null) return <FailedLayer sentence={failed} />;
  return <LiveLayer {...props} fail={(hook, thrown) => setFailed(layerThrew(props.slot.layerId, props.slot.kind, hook, thrown))} />;
}

/**
 * The live mount: an `<svg>` the size of the layer's box, named by the layer's
 * `describe`, and the `<g>` inside it handed to the adapter in a layout
 * effect, after the `<g>` is in the document. Mounted once per adapter and
 * spec, updated with each new draw, unmounted with the frame — or when it
 * fails, since the sentence then takes its place. The adapter owns everything
 * inside the `<g>`; what it reports goes to the frame's warning collection
 * under its layer.
 */
function LiveLayer<Spec>({ adapter, spec, draw, slot, fail }: MountedProps<Spec> & { readonly fail: (hook: 'mount' | 'update', thrown: unknown) => void }): JSX.Element {
  const g = useRef<SVGGElement>(null);
  const mounted = useRef<{ readonly layer: LayerMount; drawn: MarkDraw } | null>(null);
  const { publish, includeValues } = useLayerSummary(draw.viewId, slot.layerId);
  const latest = useRef(draw);
  latest.current = draw;
  const [reported, setReported] = useState(NONE);
  const [hosted, setHosted] = useState<JSX.Element | null>(null);
  const context = useMemo<HostedContext>(
    () => ({
      includeValues,
      report: (warnings) => {
        const texts = Array.from(warnings).filter((text): text is string => typeof text === 'string' && text.length > 0);
        setReported((previous) => (same(previous, texts) ? previous : texts));
      },
      [REACT_HOST]: { show: setHosted },
    }),
    [includeValues],
  );
  useIsomorphicLayoutEffect(() => {
    let layer: LayerMount;
    try {
      // a layout effect runs after the `<g>` is in the document, so the ref is set
      layer = adapter.mount(g.current!, latest.current, spec, context);
    } catch (thrown) {
      fail('mount', thrown);
      return;
    }
    mounted.current = { layer, drawn: latest.current };
    publish(layer);
    return () => {
      mounted.current = null;
      unmountQuietly(layer);
    };
  }, [adapter, spec, context, publish]);
  useIsomorphicLayoutEffect(() => {
    // the mount above drew this draw already (or failed, and the sentence is on its way); every later one is an update
    const current = mounted.current;
    if (current === null || current.drawn === draw) return;
    current.drawn = draw;
    try {
      current.layer.update(draw);
      publish(current.layer);
    } catch (thrown) {
      fail('update', thrown);
    }
  }, [draw, publish]);
  return (
    <>
      <LayerWarnings texts={reported} />
      <svg className="vzf-layer-mount" role="group" aria-label={slot.description} width={draw.width} height={draw.height} viewBox={`0 0 ${String(draw.width)} ${String(draw.height)}`}>
        <g ref={g} />
      </svg>
      {/* a React mark that reached this mount through a wrapped `mount`: drawn in this tree, never a second root (the `<g>` is set before any mount can show it) */}
      {hosted === null ? null : createPortal(hosted, g.current!)}
    </>
  );
}

/**
 * A layer taken down after it failed, or with the frame: its `unmount` is
 * asked, and a throw from it has nowhere to be said — the layer is already
 * gone from the picture, and its sentence (if it failed) already stands.
 */
function unmountQuietly(layer: LayerMount): void {
  try {
    layer.unmount();
  } catch {
    // nothing is drawn any more for a sentence to replace
  }
}
