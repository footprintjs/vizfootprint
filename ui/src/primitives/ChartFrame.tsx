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
 */
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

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
  const [size, setSize] = useState<ChartSize | null>(null);
  const picture = props.thumbnail !== undefined;
  // a picture is inert (React 18 has no `inert` prop): no pointer, no tab stop, out of the accessibility tree
  useLayoutEffect(() => {
    scaleRef.current?.toggleAttribute('inert', picture);
  });

  useLayoutEffect(() => {
    const el = ref.current;
    /* v8 ignore next -- the ref rides the div this same render returns; React attaches it before layout effects run, so it is never null here */
    if (!el) return;
    const measure = (): void => {
      // offsetWidth/offsetHeight = the UNTRANSFORMED layout border-box (the
      // frame carries no border/padding, so it equals the content box). A
      // getBoundingClientRect() here would include the FLIP morph's live
      // transform and freeze the pre-morph size into the chart (see header).
      const width = Math.floor(el.offsetWidth);
      const height = Math.floor(el.offsetHeight);
      // zero-size (display:none, or an environment without layout) — keep waiting
      if (width < 1 || height < 1) return;
      setSize((prev) => (prev !== null && prev.width === width && prev.height === height ? prev : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const thumb = size !== null && props.thumbnail !== undefined ? thumbnailSize(size, props.thumbnail) : undefined;
  return (
    <div ref={ref} className={`vzf-chart-frame${props.className ? ' ' + props.className : ''}`} data-vzf="chart-frame">
      {size !== null ? (
        <div
          ref={scaleRef}
          className="vzf-chart-scale"
          style={thumb === undefined ? undefined : { right: 'auto', bottom: 'auto', width: thumb.size.width, height: thumb.size.height, transform: `scale(${String(thumb.scale)})` }}
        >
          {props.children(thumb?.size ?? size)}
        </div>
      ) : null}
    </div>
  );
}
