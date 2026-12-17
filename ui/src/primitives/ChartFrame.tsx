/**
 * `<ChartFrame>` — the container-measurement wrapper that lets an SVG chart
 * FILL its cell instead of riding a fixed pixel height. It measures its own
 * box (a `ResizeObserver` when the browser has one, a single layout read
 * otherwise) and hands `{ width, height }` to the render prop — pass those
 * straight through as the chart's `width`/`height` so the SVG viewBox matches
 * the on-screen box 1:1 (crisp text and hairlines, no letterboxing). Until a
 * real (non-zero) size is known it renders nothing, so a chart never flashes
 * at a wrong scale.
 *
 * It measures the LAYOUT box (`offsetWidth`/`offsetHeight`), never the visual
 * box (`getBoundingClientRect`): the cockpit's FLIP morph (LY-1) plays a
 * transform animation on the ancestor cell in the very frame the layout box
 * changes, and a rect read then would return the OLD box — the inverse
 * transform makes the new layout look exactly like the previous arrangement.
 * Transforms never re-fire a ResizeObserver, so that stale size would FREEZE
 * into the chart's viewBox and letterbox the drawing (the short-charts
 * regression). Layout APIs are transform-proof, so the one observer
 * notification per arrangement change lands the true settled size.
 *
 * A THUMBNAIL (`thumbnail`, the cockpit's focus rail) is a picture of the live
 * chart: a slot smaller than the chart draws in would leave it a refusal cut to
 * a few words, so the chart is drawn at the least size it is given (the slot's
 * shape, grown until it holds `thumbnail.width` and `thumbnail.height`) and
 * scaled down to the slot with a CSS transform. Being a picture, it is inert:
 * no pointer gesture reaches it (a brush on a scaled drawing would read the
 * wrong data coordinates) and no tab stop is inside it; whoever shows it puts
 * the control that acts on it beside it. The chart's content always rides the
 * same wrapper (`.vzf-chart-scale`), so becoming a thumbnail never remounts it.
 *
 * A CHANGE OF LAYOUT (`layout`, the cockpit leaving Focus for Flow, say) never
 * draws a chart at the size it had in the layout it left: until the frame has
 * measured its new box (in a layout effect, in the same commit, before paint)
 * it keeps what it last drew, and the chart is not rendered at the stale size,
 * where a plot chart would mount its refusal (a 103 × 74 thumbnail slot).
 */
import { useRef, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect.js';

export interface ChartSize {
  readonly width: number;
  readonly height: number;
}

export interface ChartFrameProps {
  /** Render the chart at the measured size (a thumbnail: at the size it is drawn at before scaling). */
  readonly children: (size: ChartSize) => ReactNode;
  readonly className?: string;
  /** Draw as an inert picture: at least this size, in the frame's shape, scaled down to the frame. */
  readonly thumbnail?: { readonly width?: number; readonly height?: number };
  /**
   * The layout the frame is in, named by whoever lays it out (the cockpit: its preset, the cell's part in it, its rows).
   * When it changes, the frame measures its new box before it draws again and never draws, or lets its chart refuse,
   * at a size from the layout it has left. Omitted: one layout for the frame's life.
   */
  readonly layout?: string;
}

/** The size a thumbnail's chart is drawn at: the frame's shape, grown until it holds the least size; and the scale back to the frame. */
export function thumbnailSize(frame: ChartSize, least: { readonly width?: number; readonly height?: number }): { readonly size: ChartSize; readonly scale: number } {
  const grow = Math.max(1, (least.width ?? 0) / frame.width, (least.height ?? 0) / frame.height);
  const size = { width: Math.ceil(frame.width * grow), height: Math.ceil(frame.height * grow) };
  return { size, scale: Math.min(frame.width / size.width, frame.height / size.height) };
}

export function ChartFrame(props: ChartFrameProps): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<HTMLDivElement | null>(null);
  // the size, and the layout it was measured in (`props.layout`)
  const [measured, setMeasured] = useState<{ readonly size: ChartSize; readonly layout: string | undefined } | null>(null);
  const layoutRef = useRef(props.layout);
  layoutRef.current = props.layout;
  /** What this frame last drew: kept while its size is from a layout it has left, until the new one is measured. */
  const drawn = useRef<ReactNode>(null);
  const picture = props.thumbnail !== undefined;
  // a picture is inert (React 18 has no `inert` prop): no pointer, no tab stop, out of the accessibility tree
  useIsomorphicLayoutEffect(() => {
    scaleRef.current?.toggleAttribute('inert', picture);
  });

  /** Read the layout box and keep it with the layout it belongs to. */
  const measure = (): void => {
    const el = ref.current;
    /* v8 ignore next -- the ref rides the div this same render returns; React attaches it before layout effects run, so it is never null here */
    if (!el) return;
    // offsetWidth/offsetHeight = the UNTRANSFORMED layout border-box (the
    // frame carries no border/padding, so it equals the content box). A
    // getBoundingClientRect() here would include the FLIP morph's live
    // transform and freeze the pre-morph size into the chart (see header).
    const width = Math.floor(el.offsetWidth);
    const height = Math.floor(el.offsetHeight);
    // Keep observing the empty frame. Unmount its drawing so its chart
    // description and any pointing handles retire together on collapse.
    if (width < 1 || height < 1) {
      setMeasured(null);
      return;
    }
    const layout = layoutRef.current;
    setMeasured((prev) => (prev !== null && prev.size.width === width && prev.size.height === height && prev.layout === layout ? prev : { size: { width, height }, layout }));
  };
  // on mount, and in the very commit the frame enters a new layout: a layout effect, so the new size lands before paint
  useIsomorphicLayoutEffect(measure, [props.layout]);
  useIsomorphicLayoutEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current!);
    return () => observer.disconnect();
    // `measure` reads refs only: one observer for the frame's life
  }, []);

  const frameClass = `vzf-chart-frame${props.className ? ' ' + props.className : ''}`;
  // a size measured in a layout this frame has left is never drawn: the frame keeps what it last drew (a drawing that
  // was right where it was) for the one commit before the layout effect above measures the new box
  if (measured !== null && measured.layout !== props.layout && drawn.current !== null) {
    return <div ref={ref} className={frameClass} data-vzf="chart-frame">{drawn.current}</div>;
  }
  const size = measured?.size ?? null;
  const thumb = size !== null && props.thumbnail !== undefined ? thumbnailSize(size, props.thumbnail) : undefined;
  drawn.current =
    size === null ? null : (
      <div
        ref={scaleRef}
        className="vzf-chart-scale"
        style={thumb === undefined ? undefined : { right: 'auto', bottom: 'auto', width: thumb.size.width, height: thumb.size.height, transform: `scale(${String(thumb.scale)})` }}
      >
        {props.children(thumb?.size ?? size)}
      </div>
    );
  return (
    <div ref={ref} className={frameClass} data-vzf="chart-frame">
      {drawn.current}
    </div>
  );
}
