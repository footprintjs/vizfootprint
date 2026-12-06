import { useLayoutEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type { MarkDraw } from '../markDraw.js';
import type { LayerAdapter, LayerMount } from './types.js';

/** A React mark over the one draw every first-party kind is drawn from (`barMark`, `lineMark`, …). */
export type ReactMark<Spec> = (draw: MarkDraw, spec: Spec) => JSX.Element;

/** Everything an adapter answers, except `mount`: the bridge builds that from the React mark. */
export type ReactLayerSpec<Spec> = Omit<LayerAdapter<Spec>, 'mount'> & { readonly mark: ReactMark<Spec> };

/**
 * The React mark behind each adapter this bridge built. A frame drawing one of
 * them renders the mark INLINE, in its own React tree, so the markup is the
 * mark's own, byte for byte, and the layer joins the frame's contexts (its
 * warning collection, its legend actions) the way it always did.
 */
const REACT_MARKS = new WeakMap<LayerAdapter<never>, ReactMark<never>>();

/**
 * THE BRIDGE, BOTH WAYS, one owner. A React mark becomes a framework-free
 * adapter ({@link reactLayer}): its `mount` renders the mark into the `<g>` it
 * is given, through a React root of its own. And a frame draws any adapter
 * ({@link layerElement}): a React one inline, any other through its `mount`.
 */
export function reactLayer<Spec>(spec: ReactLayerSpec<Spec>): LayerAdapter<Spec> {
  const { mark, ...answers } = spec;
  const adapter: LayerAdapter<Spec> = {
    ...answers,
    mount(g, draw, given) {
      const root = createRoot(g);
      // synchronous, as the whole-chart bridge renders: the caller's next line sees the drawn layer
      const paint = (next: MarkDraw): void => flushSync(() => root.render(mark(next, given)));
      paint(draw);
      return { update: paint, unmount: () => root.unmount() };
    },
  };
  REACT_MARKS.set(adapter as LayerAdapter<never>, mark as ReactMark<never>);
  return adapter;
}

/** One layer as the frame draws it: the adapter's React mark inline where it has one, its `mount` otherwise. */
export function layerElement<Spec>(adapter: LayerAdapter<Spec>, spec: Spec, draw: MarkDraw): JSX.Element {
  const mark = REACT_MARKS.get(adapter as LayerAdapter<never>) as ReactMark<Spec> | undefined;
  return mark === undefined ? <MountedLayer adapter={adapter} spec={spec} draw={draw} /> : mark(draw, spec);
}

/**
 * A FRAMEWORK-FREE LAYER IN A REACT FRAME: an `<svg>` the size of the layer's
 * box, and the `<g>` inside it handed to the adapter. Mounted once per adapter
 * and spec, updated with each new draw, unmounted with the frame. The adapter
 * owns everything inside the `<g>`; React never renders into it.
 */
function MountedLayer<Spec>({ adapter, spec, draw }: { readonly adapter: LayerAdapter<Spec>; readonly spec: Spec; readonly draw: MarkDraw }): JSX.Element {
  const g = useRef<SVGGElement>(null);
  const mounted = useRef<{ readonly layer: LayerMount; drawn: MarkDraw } | null>(null);
  const latest = useRef(draw);
  latest.current = draw;
  useLayoutEffect(() => {
    // a layout effect runs after the `<g>` is in the document, so the ref is set
    const layer = adapter.mount(g.current!, latest.current, spec);
    mounted.current = { layer, drawn: latest.current };
    return () => {
      mounted.current = null;
      layer.unmount();
    };
  }, [adapter, spec]);
  useLayoutEffect(() => {
    // the mount above drew this draw already; every later one is an update
    const current = mounted.current!;
    if (current.drawn === draw) return;
    current.drawn = draw;
    current.layer.update(draw);
  }, [draw]);
  return (
    <svg className="vzf-layer-mount" width={draw.width} height={draw.height} viewBox={`0 0 ${String(draw.width)} ${String(draw.height)}`}>
      <g ref={g} />
    </svg>
  );
}
